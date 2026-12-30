import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { botState, populate, restoreBotState, ruleBotHook, type BotState } from "@lanes/agents";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import {
  addTruck, applyAction, companyAccount, createWorld, dailyReceivables, dayOf, dealerPrice, decodeWorld, deliverOrders, encodeWorld, formCompany, HOLDER_NPC_FACTOR, hookedTrailer, launchToken, loanStakeAccount, newTrailer,
  openListings, partnerOf, releaseLaunchHolds, sellableFd, stakeAccount, stepHour, stockWholesaleFd, tractorPrice, tractorScrapFd, trailerPrice, trailerScrapFd, trailerValue, truckById, truckValue, unhook, workingCapital, salesTaxOn, writeOffRig,
  type Action, type Business, type Company, type Facility, type PurchaseLoan, type Trailer, type Truck, type World,
} from "../src/index.js";
import { gameRunWorld } from "./game-run-world.js";

/**
 * What a company holds at the token's launch besides its cash (token.launch.betaLocks: deposits, assets, paper), and the
 * basis of a unit an owner takes from its own dealership's stock (businesses.ownStockBasis). One company with one of each
 * is taken through a launch with each switch on alone and with all of them; then each way a thing turns back into FD, to
 * the cent; what is bought after the launch; and a world played hour by hour through its launch with all four on.
 */
const BASE = applyLevers(gameRunWorld(), {
  "breakdowns.per1000MiNew": 0,
  "unlockLadder.enabled": false,
  "unlockLadder.beta.enabled": false,
  "token.fees.enabled": false,
  "token.settlementFee.enabled": false,
});
const net = buildNetwork(hubs, BASE);
const DAY = BASE.time.gameMinutesPerDay;
const LAUNCH = 120;
const DEPOSITS = { "token.launch.betaLocks.deposits": true };
const ASSETS = { "token.launch.betaLocks.assets": true };
const PAPER = { "token.launch.betaLocks.paper": true };
const OWN_STOCK = { "businesses.ownStockBasis": true };
const ALL = { ...DEPOSITS, ...ASSETS, ...PAPER, ...OWN_STOCK };
const OK = { ok: true };

const cents = (fd: number): number => Math.round(fd * 100) / 100;
const world = (levers: Record<string, unknown> = {}): World => createWorld({ cfg: applyLevers(BASE, levers), net, feeds: neutralFeeds, seed: 7 });
const company = (w: World, name: string): Company => formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
const cash = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));
const locked = (w: World, c: Company): number => w.ledger.locked(companyAccount(c.id));
const act = (w: World, c: Company, a: Action): void => expect(applyAction(w, c.id, a)).toEqual(OK);
/** Sets a company's cash to `fd`, `lockedFd` of it spend-only. */
function setCash(w: World, c: Company, fd: number, lockedFd = 0): void {
  const d = cents(fd - cash(w, c));
  if (d > 0) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), d, "test");
  else if (d < 0) w.ledger.post(w.t, companyAccount(c.id), "sink:fines", -d, "test");
  w.ledger.unlock(companyAccount(c.id), locked(w, c));
  w.ledger.lock(companyAccount(c.id), lockedFd);
}
/** What `f` brings a company: the FD in all, and the spend-only part of it. */
function brings(w: World, c: Company, f: () => void): { fd: number; spendOnly: number } {
  const [fd, spendOnly] = [cash(w, c), locked(w, c)];
  f();
  w.ledger.assertBalanced();
  return { fd: cents(cash(w, c) - fd), spendOnly: cents(locked(w, c) - spendOnly) };
}
const worn = { odometer: 180_000, milesSinceRebuild: 60_000, builtDay: -200 };
/** A person's company with a used rig to sell, and a buyer for it. */
function buyRig(w: World, c: Company, finance = false): Truck {
  const seller = company(w, "Seller");
  const truck = addTruck(w, seller, "owned", "workhorse", "van");
  Object.assign(truck, worn);
  const askFd = truckValue(w, truck);
  act(w, seller, { type: "list_truck", truckId: truck.id, askFd, floorFd: askFd, stepFd: 0.01 });
  act(w, c, { type: "buy_listing", listingId: openListings(w).at(-1)!.id, finance });
  return truck;
}
function buyBusiness(w: World, c: Company, kind: "shop" | "dealership", hubId: string): Business {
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
function buyer(w: World, fd = 5_000_000): Company {
  const c = company(w, "Buyer");
  setCash(w, c, fd);
  return c;
}

/** One company with one of each, before the launch. */
interface Cast {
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
const INVOICE = 8_000.55;
const OWED = 20_000;
function cast(levers: Record<string, unknown> = {}): Cast {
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
const stakeOf = (x: Cast): number => x.w.ledger.balance(loanStakeAccount(x.loan.id));
/** The token launches as midnight of day LAUNCH strikes. */
function launch(x: Cast): Cast {
  x.w.t = LAUNCH * DAY;
  launchToken(x.w);
  x.w.ledger.assertBalanced();
  return x;
}
/** What is spend-only in what the company holds, by the switch that sets it. */
function held(x: Cast) {
  const { w } = x;
  return {
    deposits: [x.leased.depositFd, x.leased.depositLockedFd ?? 0],
    assets: {
      tractor: x.rig.lockedBasisFd ?? 0,
      trailer: x.trailer.lockedBasisFd ?? 0,
      spare: x.spare.lockedBasisFd ?? 0,
      financed: truckById(w, x.loan.truckId).lockedBasisFd ?? 0,
      facility: x.facility.lockedBasisFd ?? 0,
      shop: x.shop.lockedBasisFd ?? 0,
      dealership: x.dealership.lockedBasisFd ?? 0,
      stock: x.dealership.stockLockedFd ?? 0,
      stake: [w.ledger.balance(loanStakeAccount(x.loan.id)), w.ledger.locked(loanStakeAccount(x.loan.id))],
    },
    paper: {
      invoices: w.receivables.map((r) => [r.payer, r.amountFd, r.holder]),
      carrierCash: [cash(w, x.carrier), locked(w, x.carrier)],
      bond: [w.ledger.balance(stakeAccount(x.brokerage.id)), w.ledger.locked(stakeAccount(x.brokerage.id))],
    },
  };
}

describe("the switches", () => {
  it("are off in the base config and in the live levers", () => {
    for (const cfg of [economyConfig, withLiveLevers()] as EconomyConfig[]) {
      expect(cfg.token.launch.betaLocks).toEqual({ deposits: false, assets: false, paper: false });
      expect(cfg.businesses.ownStockBasis).toBe(false);
    }
  });

  it("a config without the keys launches as one with the switches off does, and the launch's record has no totals", () => {
    const off = launch(cast());
    const { betaLocks: _a, ...launchCfg } = BASE.token.launch;
    const { ownStockBasis: _b, ...businesses } = BASE.businesses;
    const x = cast();
    x.w.cfg = { ...BASE, token: { ...BASE.token, launch: launchCfg }, businesses } as unknown as EconomyConfig;
    launch(x);
    expect(encodeWorld(x.w) === encodeWorld(off.w)).toBe(true);
    expect("betaLocks" in off.w.token.launch!).toBe(false);
  });
});

describe("the launch, for a company with one of each", () => {
  const off = held(launch(cast()));
  const day = launch(cast()); // the values of the day
  const value = (t: Truck): number => truckValue(day.w, { ...t, trailerId: 0 });
  const financed = truckById(day.w, day.loan.truckId);
  const want = {
    deposits: [day.leased.depositFd, day.leased.depositFd],
    assets: {
      tractor: value(day.rig),
      trailer: trailerValue(day.w, day.trailer),
      spare: trailerValue(day.w, day.spare),
      financed: value(financed),
      facility: BASE.facilities.types.warehouse.priceFd,
      shop: day.shop.purchaseFd,
      dealership: day.dealership.purchaseFd,
      stock: BASE.businesses.kinds.dealership.wholesaleShare * (3 * tractorPrice(day.w, "workhorse") + tractorPrice(day.w, "flagship") + 3 * trailerPrice(day.w, "van")),
      stake: [cents(day.loan.stakeFd), cents(day.loan.stakeFd)],
    },
    paper: {
      invoices: [[0, 3_000, HOLDER_NPC_FACTOR], [day.brokerage.id, OWED, day.carrier.id]],
      carrierCash: [5_000 + INVOICE, 5_000 + INVOICE],
      bond: [OWED, OWED],
    },
  };

  it("all off: the deposit, what it owns, the stake, the invoices and the bond stay as they were bought, with free FD", () => {
    expect(off.deposits[0]).toBeGreaterThan(0);
    expect(off.deposits[1]).toBe(0);
    const { stake, ...bases } = off.assets;
    expect(Object.values(bases)).toEqual(Object.values(bases).map(() => 0));
    expect(stake).toEqual([want.assets.stake[0], 0]);
    expect(off.paper).toEqual({ invoices: [[0, INVOICE, day.c.id], [0, INVOICE, day.carrier.id], ...want.paper.invoices], carrierCash: [5_000, 5_000], bond: [OWED, 0] });
  });

  it("deposits: the lease deposit is spend-only in full, and nothing else changes", () => {
    const x = launch(cast(DEPOSITS));
    expect(held(x)).toEqual({ ...off, deposits: want.deposits });
    expect(x.w.token.launch!.betaLocks).toEqual({ depositsFd: cents(want.deposits[0]!) });
  });

  it("assets: each thing it owns gets its value of the day as its spend-only basis, a business what was paid for it, a dealership's stock its wholesale value, a loan's stake is spend-only, and nothing else changes", () => {
    const x = launch(cast(ASSETS));
    expect(held(x)).toEqual({ ...off, assets: want.assets });
    const { assetsFd, stakesFd, ...rest } = x.w.token.launch!.betaLocks!;
    const { stake, ...bases } = want.assets;
    expect(rest).toEqual({});
    expect(stakesFd).toBe(stake[1]);
    // Every company's things count, not this one's alone: here it is the only one with any.
    expect(assetsFd).toBeCloseTo(Object.values(bases).reduce((s, fd) => s + fd, 0) + trailerValue(day.w, hookedTrailer(day.w, financed)!), 1);
  });

  it("paper: the shippers' invoices are paid before the reset as cash of that day, the bond kept behind open paper is spend-only, and nothing else changes", () => {
    const x = launch(cast(PAPER));
    expect(held(x)).toEqual({ ...off, paper: want.paper });
    expect(x.w.token.launch!.betaLocks).toEqual({ paperFd: cents(2 * INVOICE), bondsFd: OWED });
    // The reset reads the invoices as cash: over its working capital a company keeps no more than it would have.
    const plain = launch(cast());
    expect(cash(x.w, x.c)).toBe(cash(plain.w, plain.c));
    expect(cash(x.w, x.c)).toBeCloseTo(workingCapital(x.w, x.c), 1);
    expect(x.w.token.launch!.supplyBeforeFd - plain.w.token.launch!.supplyBeforeFd).toBeCloseTo(2 * INVOICE, 1);
  });

  it("ownStockBasis alone: the launch is as without it", () => {
    const x = launch(cast(OWN_STOCK));
    expect(held(x)).toEqual(off);
    expect(x.w.token.launch!.betaLocks).toBeUndefined();
  });

  it("all four: what each does alone", () => {
    const x = launch(cast(ALL));
    expect(held(x)).toEqual(want);
    expect(Object.keys(x.w.token.launch!.betaLocks!).sort()).toEqual(["assetsFd", "bondsFd", "depositsFd", "paperFd", "stakesFd"]);
  });

  it("a basis already higher than the day's value is kept, and one under it is raised to it", () => {
    for (const times of [2, 0.5]) {
      const x = cast(ASSETS);
      const { stake: _s, financed: _f, ...bases } = want.assets;
      x.rig.lockedBasisFd = bases.tractor * times;
      x.trailer.lockedBasisFd = bases.trailer * times;
      x.spare.lockedBasisFd = bases.spare * times;
      x.facility.lockedBasisFd = bases.facility * times;
      x.shop.lockedBasisFd = bases.shop * times;
      x.dealership.lockedBasisFd = bases.dealership * times;
      x.dealership.stockLockedFd = bases.stock * times;
      const got = held(launch(x)).assets;
      for (const k of Object.keys(bases) as (keyof typeof bases)[]) expect(got[k]).toBeCloseTo(bases[k] * Math.max(1, times), 6);
    }
  });
});

describe("betaLocks.deposits: a deposit coming back", () => {
  it("is spend-only in full when the lease is handed back, and free without the switch", () => {
    for (const [levers, share] of [[DEPOSITS, 1], [ALL, 1], [{}, 0]] as const) {
      const x = launch(cast(levers));
      const fd = cents(x.leased.depositFd);
      expect(brings(x.w, x.c, () => act(x.w, x.c, { type: "return_lease", truckId: x.leased.id }))).toEqual({ fd, spendOnly: fd * share });
    }
  });

  it("a part paid in after the launch comes back as it was paid", () => {
    const x = launch(cast(DEPOSITS));
    const before = x.leased.depositFd;
    x.leased.depositFd += 1_000;
    x.leased.depositDueFd = x.leased.depositFd;
    const got = brings(x.w, x.c, () => act(x.w, x.c, { type: "return_lease", truckId: x.leased.id }));
    expect(got).toEqual({ fd: cents(before + 1_000), spendOnly: cents(before) });
  });
});

/** The ways a thing held at the launch turns back into FD: what it brings, and its spend-only basis. */
const feeShare = BASE.usedMarket.feePct;
const sellRig = (x: Cast, truck: Truck, askFd: number): void => {
  act(x.w, x.c, { type: "list_truck", truckId: truck.id, askFd, floorFd: askFd, stepFd: 0.01 });
  act(x.w, buyer(x.w), { type: "buy_listing", listingId: openListings(x.w).at(-1)!.id });
};
const sellAsset = (x: Cast, kind: "facility" | "business", refId: number, askFd: number): Company => {
  act(x.w, x.c, { type: "list_asset_sale", kind, refId, askFd });
  const b = buyer(x.w);
  act(x.w, b, { type: "buy_asset_sale", saleId: x.w.assetSales.at(-1)!.id });
  return b;
};
/** [the way, the basis behind it, what is asked for it (null: the price isn't the seller's), how] */
type Way = [string, (x: Cast) => number, ((x: Cast, askFd: number) => void) | null, ((x: Cast) => void) | null];
const WAYS: Way[] = [
  ["a truck and its trailer sold on the used market", (x) => truckValue(x.w, x.rig), (x, ask) => sellRig(x, x.rig, ask), null],
  ["a tractor sold alone", (x) => truckValue(x.w, { ...x.rig, trailerId: 0 }), (x, ask) => { unhook(x.w, x.rig); sellRig(x, x.rig, ask); }, null],
  ["a trailer sold alone", (x) => trailerValue(x.w, x.spare), (x, ask) => {
    act(x.w, x.c, { type: "list_trailer", trailerId: x.spare.id, askFd: ask, floorFd: ask, stepFd: 0.01 });
    act(x.w, Object.assign(buyer(x.w), { yard: "small" }), { type: "buy_listing", listingId: openListings(x.w).at(-1)!.id });
  }, null],
  ["a facility sold", () => BASE.facilities.types.warehouse.priceFd, (x, ask) => void sellAsset(x, "facility", x.facility.id, ask), null],
  ["a business sold", (x) => x.shop.purchaseFd, (x, ask) => void sellAsset(x, "business", x.shop.id, ask), null],
  ["a dealership sold with its stock", (x) => x.dealership.purchaseFd + stockWholesaleFd(x.w, x.dealership), (x, ask) => {
    sellAsset(x, "business", x.dealership.id, ask);
  }, null],
  ["a truck and its trailer traded in", (x) => truckValue(x.w, x.rig), null, (x) => {
    const dealer = buyer(x.w);
    act(x.w, x.c, { type: "trade_in", truckId: x.rig.id, dealershipId: buyBusiness(x.w, dealer, "dealership", "HOU").id });
  }],
  ["a tractor scrapped", (x) => truckValue(x.w, { ...x.rig, trailerId: 0 }), null, (x) => act(x.w, x.c, { type: "scrap_truck", truckId: x.rig.id })],
  ["a trailer scrapped", (x) => trailerValue(x.w, x.spare), null, (x) => act(x.w, x.c, { type: "scrap_trailer", trailerId: x.spare.id })],
  ["a truck and its trailer written off, paid by the insurer", (x) => truckValue(x.w, x.rig), null, (x) => void writeOffRig(x.w, x.c, x.rig)],
];

describe("betaLocks.assets: what each thing brings", () => {
  for (const [name, basisOf, sell, other] of WAYS) {
    it(`${name}: spend-only FD up to its basis, free FD over it`, () => {
      for (const times of sell ? [0.5, 1, 1.4] : [1]) {
        const ends = [ALL, ASSETS, {}].map((levers) => {
          const x = launch(cast(levers));
          const basis = basisOf(x);
          const got = brings(x.w, x.c, () => (sell ? sell(x, basis * times) : other!(x)));
          return { basis, got };
        });
        for (const { basis, got } of ends.slice(0, 2)) {
          expect(got.fd).toBeGreaterThan(0);
          expect(got.spendOnly).toBeCloseTo(Math.min(got.fd, basis), 1);
          if (sell) expect(got.fd).toBeCloseTo(basis * times * (1 - feeShare), 1);
          if (times > 1) expect(got.fd - got.spendOnly).toBeCloseTo(basis * (times * (1 - feeShare) - 1), 1); // some of it free
        }
        // Without the switches the same thing brings the same FD, all of it free.
        expect(ends[2]!.got.fd).toBeCloseTo(ends[0]!.got.fd, 1);
        expect(ends[2]!.got.spendOnly).toBe(0);
      }
    });
  }

  it("scrap and the insurer pay less than the basis, so all of it is spend-only", () => {
    const x = launch(cast(ASSETS));
    expect(brings(x.w, x.c, () => act(x.w, x.c, { type: "scrap_truck", truckId: x.rig.id })).spendOnly).toBeCloseTo(tractorScrapFd(x.w, x.rig), 2);
    expect(brings(x.w, x.c, () => act(x.w, x.c, { type: "scrap_trailer", trailerId: x.spare.id })).spendOnly).toBeCloseTo(trailerScrapFd(x.w, x.spare), 2);
    const y = launch(cast(ASSETS));
    const worth = truckValue(y.w, y.rig);
    expect(brings(y.w, y.c, () => void writeOffRig(y.w, y.c, y.rig)).spendOnly).toBeCloseTo(worth - BASE.assets.physicalDamage.deductibleFd, 1);
  });

  it("a tractor and its trailer sold apart bring what they bring sold together", () => {
    const [together, apart] = [launch(cast(ASSETS)), launch(cast(ASSETS))];
    const one = brings(together.w, together.c, () => sellRig(together, together.rig, truckValue(together.w, together.rig) * 1.4));
    const two = brings(apart.w, apart.c, () => {
      unhook(apart.w, apart.rig);
      sellRig(apart, apart.rig, truckValue(apart.w, apart.rig) * 1.4);
      const askFd = trailerValue(apart.w, apart.trailer) * 1.4;
      act(apart.w, apart.c, { type: "list_trailer", trailerId: apart.trailer.id, askFd, floorFd: askFd, stepFd: 0.01 });
      act(apart.w, Object.assign(buyer(apart.w), { yard: "small" }), { type: "buy_listing", listingId: openListings(apart.w).at(-1)!.id });
    });
    expect(two.fd).toBeCloseTo(one.fd, 1);
    expect(two.spendOnly).toBeCloseTo(one.spendOnly, 1);
  });

  it("the stake comes back spend-only when its loan is paid off", () => {
    for (const [levers, share] of [[ASSETS, 1], [ALL, 1], [{}, 0]] as const) {
      const x = launch(cast(levers));
      setCash(x.w, x.c, 500_000);
      const stake = stakeOf(x);
      act(x.w, x.c, { type: "pay_off_loan", loanId: x.loan.id });
      expect(x.loan.status).toBe("repaid");
      expect(stakeOf(x)).toBe(0);
      expect(locked(x.w, x.c)).toBeCloseTo(stake * share, 2);
    }
  });

  it("a unit of the dealership's stock brings its owner spend-only FD for its share of the stock's basis, free FD over it", () => {
    const [x, off] = [launch(cast(ASSETS)), launch(cast())];
    const units = 7;
    const share = x.dealership.stockLockedFd! / units;
    const get = (y: Cast) => brings(y.w, y.c, () => act(y.w, buyer(y.w), { type: "buy_asset", tier: "flagship", trailer: "van", replaceNpcLease: false, tractorOnly: true, dealershipId: y.dealership.id }));
    const [a, b] = [get(x), get(off)];
    expect(a.fd).toBeCloseTo(tractorPrice(x.w, "flagship") * x.dealership.markup, 1);
    expect(a.spendOnly).toBeCloseTo(Math.min(a.fd, share), 1);
    expect(a.fd).toBeGreaterThan(share);
    expect(x.dealership.stockLockedFd).toBeCloseTo(share * (units - 1), 2);
    expect(b).toEqual({ fd: a.fd, spendOnly: 0 });
  });

  it("a buyer's basis is what the buyer paid with spend-only FD, and the old owner's ends", () => {
    const x = launch(cast(ASSETS));
    const next = company(x.w, "Next");
    setCash(x.w, next, 1_000_000, 30_000);
    const askFd = truckValue(x.w, x.rig);
    act(x.w, x.c, { type: "list_truck", truckId: x.rig.id, askFd, floorFd: askFd, stepFd: 0.01 });
    act(x.w, next, { type: "buy_listing", listingId: openListings(x.w).at(-1)!.id });
    expect(x.rig.lockedBasisFd).toBeCloseTo(30_000 - salesTaxOn(x.w, askFd), 1); // the sales tax took its part of the 30,000 first
    expect([x.trailer.lockedBasisFd, x.trailer.launchBasis]).toEqual([0, undefined]);
    const shopper = sellAsset(x, "business", x.dealership.id, 500_000);
    expect([x.dealership.ownerId, x.dealership.lockedBasisFd, x.dealership.stockLockedFd]).toEqual([shopper.id, 0, 0]);
  });

  it("a trade-in on a dealership's used lot at the launch is its owner's: sold, it brings the owner spend-only FD up to its value that day", () => {
    for (const levers of [ASSETS, {}]) {
      const x = cast(levers);
      const seller = company(x.w, "Trader");
      setCash(x.w, seller, 500_000);
      const truck = buyRig(x.w, seller);
      act(x.w, seller, { type: "trade_in", truckId: truck.id, dealershipId: x.dealership.id });
      expect([truck.companyId, hookedTrailer(x.w, truck)!.companyId]).toEqual([0, 0]);
      launch(x);
      const l = openListings(x.w).find((y) => y.truckId === truck.id)!;
      const basis = truckValue(x.w, truck);
      const got = brings(x.w, x.c, () => act(x.w, buyer(x.w), { type: "buy_listing", listingId: l.id }));
      expect(got.fd).toBeCloseTo(l.askFd * (1 - feeShare), 1);
      expect(got.spendOnly).toBeCloseTo(levers === ASSETS ? Math.min(got.fd, basis) : 0, 1);
    }
  });

  it("a truck and trailer paid for and on their way at the launch bring their basis with them", () => {
    for (const levers of [ASSETS, {}]) {
      const x = cast(levers);
      setCash(x.w, x.c, 1_000_000);
      act(x.w, x.c, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false });
      launch(x);
      const order = x.w.orders[0]!;
      const priceFd = dealerPrice(x.w, order);
      expect(order.lockedPaidFd).toBeCloseTo(levers === ASSETS ? priceFd : 0, 6);
      x.w.t = Math.max(x.w.t, order.dueDay * DAY);
      deliverOrders(x.w);
      const truck = x.w.trucksByCompany.get(x.c.id)!.at(-1)!;
      const got = brings(x.w, x.c, () => sellRig(x, truck, priceFd * 1.4));
      expect(got.fd).toBeCloseTo(priceFd * 1.4 * (1 - feeShare), 1);
      expect(got.spendOnly).toBeCloseTo(levers === ASSETS ? priceFd : 0, 1);
    }
  });
});

describe("betaLocks.paper: the bond a brokerage keeps", () => {
  it("pays the carrier it stands behind in spend-only FD", () => {
    for (const [levers, share] of [[PAPER, 1], [ALL, 1], [{}, 0]] as const) {
      const x = launch(cast(levers));
      for (const r of x.w.receivables) r.dueDay = LAUNCH;
      x.w.receivables = x.w.receivables.filter((r) => r.payer !== 0);
      expect(brings(x.w, x.carrier, () => dailyReceivables(x.w))).toEqual({ fd: OWED, spendOnly: OWED * share });
    }
  });

  it("burns when its paper is paid another way, and FD staked since the launch stays as it was staked", () => {
    for (const levers of [PAPER, {}]) {
      const x = launch(cast(levers));
      setCash(x.w, x.brokerage, 50_000);
      act(x.w, x.brokerage, { type: "stake_fd", fd: 40_000 });
      x.w.receivables = [];
      releaseLaunchHolds(x.w);
      const acct = stakeAccount(x.brokerage.id);
      expect([x.w.ledger.balance(acct), x.w.ledger.locked(acct), x.brokerage.stakedFd]).toEqual([40_000, 0, 40_000]);
      x.w.ledger.assertBalanced();
    }
  });
});

describe("businesses.ownStockBasis: a unit an owner takes from its own dealership's stock", () => {
  const RIG = { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false } as const;
  const wholesale = BASE.businesses.kinds.dealership.wholesaleShare;

  it("takes its share of the stock's spend-only basis, by wholesale value, on the order it fills", () => {
    const x = launch(cast(ALL));
    setCash(x.w, x.c, 100_000);
    const basis = x.dealership.stockLockedFd!;
    const unit = wholesale * (tractorPrice(x.w, "workhorse") + trailerPrice(x.w, "van"));
    act(x.w, x.c, { ...RIG, dealershipId: x.dealership.id });
    expect(x.w.orders.at(-1)!.lockedPaidFd).toBeCloseTo(unit, 2); // the whole stock's basis is its wholesale value here
    expect(x.dealership.stockLockedFd).toBeCloseTo(basis - unit, 2);
    act(x.w, x.c, { type: "buy_trailer", trailer: "van", dealershipId: x.dealership.id });
    expect(x.w.orders.at(-1)!.lockedPaidFd).toBeCloseTo(wholesale * trailerPrice(x.w, "van"), 2);
    // Delivered and sold, the rig brings spend-only FD up to that.
    const order = x.w.orders.find((o) => o.kind === "rig")!;
    x.w.t = order.dueDay * DAY;
    deliverOrders(x.w);
    const truck = x.w.trucksByCompany.get(x.c.id)!.at(-1)!;
    expect((truck.lockedBasisFd ?? 0) + (hookedTrailer(x.w, truck)!.lockedBasisFd ?? 0)).toBeCloseTo(unit, 2);
    unhook(x.w, truck);
    const got = brings(x.w, x.c, () => sellRig(x, truck, truckValue(x.w, truck) * 1.4));
    expect(got.spendOnly).toBeCloseTo(wholesale * tractorPrice(x.w, "workhorse"), 1);
    expect(got.fd).toBeGreaterThan(got.spendOnly);
  });

  it("the last unit takes what is left of it, and the bases of the units come to the stock's", () => {
    const x = launch(cast(ALL));
    setCash(x.w, x.c, 400_000);
    const basis = (x.dealership.stockLockedFd = 100_000); // as of stock bought partly with spend-only FD
    x.dealership.stock.tractor.flagship = 0;
    x.dealership.stock.tractor.workhorse = x.dealership.stock.trailer.van = 2;
    for (let i = 0; i < 2; i++) act(x.w, x.c, { ...RIG, dealershipId: x.dealership.id });
    expect(x.w.orders.map((o) => o.lockedPaidFd!).reduce((a, b) => a + b, 0)).toBeCloseTo(basis, 4);
    expect(x.dealership.stockLockedFd).toBeCloseTo(0, 4);
  });

  it("off, the unit has no basis and the stock keeps its own; from stock bought with free FD a unit has none either way", () => {
    for (const [levers, basis] of [[ASSETS, null], [{}, 0], [OWN_STOCK, 0]] as const) {
      const x = launch(cast(levers));
      setCash(x.w, x.c, 100_000);
      const before = x.dealership.stockLockedFd ?? 0;
      act(x.w, x.c, { ...RIG, dealershipId: x.dealership.id });
      expect(x.w.orders.at(-1)!.lockedPaidFd).toBe(0);
      expect(x.dealership.stockLockedFd ?? 0).toBe(basis ?? before);
      expect(before > 0).toBe(basis === null);
    }
  });
});

describe("after the launch", () => {
  /** A company that buys one of each after the launch, with free and spend-only FD, and turns each back into FD. */
  function later(x: Cast): { fd: number; spendOnly: number }[] {
    const { w } = x;
    const c = company(w, "Later");
    setCash(w, c, 4_000_000, 900_000);
    c.yard = "small";
    const y: Cast = { ...x, c };
    const [rig, second] = [buyRig(w, c), buyRig(w, c)];
    const seller = company(w, "Yard");
    const tr = newTrailer(w, seller, "reefer", "owned");
    act(w, seller, { type: "list_trailer", trailerId: tr.id, askFd: 60_000, floorFd: 60_000, stepFd: 0.01 });
    act(w, c, { type: "buy_listing", listingId: openListings(w).at(-1)!.id });
    act(w, c, { type: "lease_truck", trailer: "van" });
    act(w, c, { type: "buy_facility", facility: "warehouse", hubId: "HOU" });
    const facility = w.facilities.at(-1)!;
    const shop = buyBusiness(w, c, "shop", "ATL");
    const dealership = buyBusiness(w, c, "dealership", "ATL");
    act(w, c, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false });
    w.receivables.push({ id: w.nextReceivableId++, payer: 0, faucet: "faucet:npc_shipper", payeeId: c.id, amountFd: 700, dueDay: LAUNCH, holder: c.id });
    const out = [brings(w, c, () => dailyReceivables(w))];
    setCash(w, c, 1_000_000);
    out.push(brings(w, c, () => sellRig(y, rig, truckValue(w, rig) * 1.4)));
    out.push(brings(w, c, () => void writeOffRig(w, c, second)));
    out.push(brings(w, c, () => act(w, c, { type: "scrap_trailer", trailerId: tr.id })));
    out.push(brings(w, c, () => void sellAsset(y, "facility", facility.id, 70_000)));
    out.push(brings(w, c, () => void sellAsset(y, "business", shop.id, 130_000)));
    out.push(brings(w, c, () => void sellAsset(y, "business", dealership.id, 900_000)));
    const order = w.orders.find((o) => o.companyId === c.id)!;
    w.t = Math.max(order.dueDay, LAUNCH + BASE.freeEntry.leases.minTermDays) * DAY;
    deliverOrders(w);
    const delivered = w.trucksByCompany.get(c.id)!.find((t) => t.lease === "owned")!;
    out.push(brings(w, c, () => sellRig(y, delivered, truckValue(w, delivered) * 1.4)));
    const leased = w.trucksByCompany.get(c.id)!.find((t) => t.lease === "lessor")!;
    out.push(brings(w, c, () => act(w, c, { type: "return_lease", truckId: leased.id })));
    expect(w.trailers.filter((t) => t.companyId === c.id && t.launchBasis)).toEqual([]);
    return out;
  }

  it("a thing bought then brings what it brings without the switches", () => {
    const [on, off] = [ALL, {}].map((levers) => later(launch(cast(levers))));
    expect(on).toEqual(off);
    expect(off!.some((x) => x.spendOnly > 0 && x.spendOnly < x.fd)).toBe(true); // some bought partly with spend-only FD
  });

  it("a world that launched before the switches were on plays by what its launch did", () => {
    const old = launch(cast());
    const text = encodeWorld(old.w);
    const { w } = decodeWorld(text, { cfg: applyLevers(BASE, ALL), net, feeds: neutralFeeds });
    expect(encodeWorld(w) === text).toBe(true);
    const c = w.companies[old.c.id - 1]!;
    const x = { ...old, w, c, rig: truckById(w, old.rig.id) };
    const got = brings(w, c, () => sellRig(x, x.rig, truckValue(w, x.rig)));
    expect(got.fd).toBeGreaterThan(0);
    expect(got.spendOnly).toBe(0);
    expect(brings(w, c, () => void sellAsset(x, "business", old.dealership.id, 500_000)).spendOnly).toBe(0);
  });
});

describe("all four on, played through the launch", () => {
  const AT = 32; // after the first month's factory run, so the dealership has stock
  const DAYS = 46;
  const cfg = applyLevers(withLiveLevers(), {
    ...ALL,
    "unlockLadder.enabled": false,
    "unlockLadder.beta.enabled": false,
    "token.betaYears": AT / BASE.time.daysPerSeason,
    "token.launch.auction.trancheFd": 400_000,
  });
  const at = buildNetwork(hubs, cfg);
  const text = (w: World): string => encodeWorld(w, botState(w));
  const named = (w: World, name: string): Company => w.companies.find((c) => c.name === name)!;
  const RIG = { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false } as const;

  /** A world of stand-ins with four people's companies in it, two of them with trucks. */
  function start(): World {
    const w = createWorld({ cfg, net: at, feeds: neutralFeeds, seed: 21 });
    populate(w, { freeOwnerOperators: 25, fleets: 0, brokers: 0, standIns: true } as never);
    for (const [name, fd] of [["Alder", 1_500_000], ["Birch", 6_000_000], ["Dogwood", 2_500_000], ["Elm", 700_000]] as const) {
      const c = company(w, name);
      setCash(w, c, fd);
      c.usd.wallet = 3_000;
      c.yard = "small";
      if (name === "Alder" || name === "Dogwood") for (const tier of ["workhorse", "highwayPro"] as const) Object.assign(addTruck(w, c, "owned", tier, "van"), worn);
    }
    return w;
  }

  /** What the four do at the start of a day, from the world alone, so a restored one does the same. */
  function orders(w: World, done: Set<string>): void {
    const day = dayOf(w.t, cfg);
    const [alder, birch, dogwood, elm] = ["Alder", "Birch", "Dogwood", "Elm"].map((n) => named(w, n)) as [Company, Company, Company, Company];
    const go = (c: Company, a: Action): void => {
      act(w, c, a);
      done.add(a.type);
    };
    const idle = (c: Company): Truck => w.trucksByCompany.get(c.id)!.find((t) => t.lease === "owned" && t.status === "idle" && !openListings(w).some((l) => l.truckId === t.id))!;
    const list = (c: Company, times: number): void => {
      const askFd = truckValue(w, idle(c)) * times;
      go(c, { type: "list_truck", truckId: idle(c).id, askFd, floorFd: askFd, stepFd: 0.01 });
    };
    const dealer = w.businesses.find((b) => b.kind === "dealership" && b.ownerId === birch.id);
    if (day === 1) {
      for (const c of [alder, birch, dogwood, elm]) go(c, { type: "pay_fee", in: "fd", file: true });
      go(birch, { type: "buy_business", kind: "dealership", hubId: "DAL" });
      go(alder, { type: "form_brokerage", name: "Alder Freight", capitalFd: 200_000 });
      go(alder, { type: "buy_facility", facility: "warehouse", hubId: "DAL" });
      go(dogwood, { type: "buy_business", kind: "shop", hubId: "HOU" });
      go(dogwood, { type: "buy_facility", facility: "warehouse", hubId: "HOU" });
      for (const c of [alder, dogwood, elm]) go(c, { type: "bid_auction", usd: 900 });
    }
    if (day === 20) {
      list(alder, 1);
      go(elm, { type: "buy_listing", listingId: openListings(w).at(-1)!.id, finance: true });
    }
    if (day === AT - 1) {
      go(alder, RIG);
      go(birch, { ...RIG, dealershipId: dealer!.id });
    }
    if (day === AT) for (const c of [alder, birch, dogwood, elm]) {
      w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 1_200_000, "test");
      go(c, { type: "pay_fee", in: "fd", file: true });
    }
    if (day === AT + 1) {
      go(birch, { ...RIG, dealershipId: dealer!.id });
      list(dogwood, 0.5);
      go(alder, { type: "buy_listing", listingId: openListings(w).at(-1)!.id });
      go(dogwood, { type: "list_asset_sale", kind: "facility", refId: w.facilities.find((f) => f.ownerId === dogwood.id)!.id, askFd: 40_000 });
      go(dogwood, { type: "list_asset_sale", kind: "business", refId: w.businesses.find((b) => b.ownerId === dogwood.id)!.id, askFd: 150_000 });
      for (const s of w.assetSales.filter((s) => s.status === "open" && s.sellerId === dogwood.id)) go(elm, { type: "buy_asset_sale", saleId: s.id });
    }
    if (day === AT + 2) {
      go(alder, { type: "trade_in", truckId: idle(alder).id, dealershipId: dealer!.id });
      go(alder, { type: "scrap_truck", truckId: idle(alder).id });
      go(elm, { type: "pay_off_loan", loanId: w.purchaseLoans.find((l) => l.borrowerId === elm.id)!.id });
    }
    if (day > AT && day % 4 === 0) for (const c of [alder, dogwood]) {
      const fd = Math.floor(sellableFd(w, c) / 3);
      if (fd > 100) go(c, { type: "sell_fd", fd });
    }
  }

  it(`${DAYS} days: the ledger is at zero each day, one seed played twice is equal, and a world saved in the hour before the launch and one saved in the hour after it restore and play on the same`, () => {
    const [a, b] = [start(), start()];
    const done = new Set<string>();
    const restored: World[] = [];
    const save = (): void => {
      const now = text(a);
      const { w, extras } = decodeWorld(now, { cfg, net: at, feeds: a.feeds });
      restoreBotState(w, extras as BotState);
      expect(text(w) === now).toBe(true);
      restored.push(w);
    };
    for (let d = 0; d < DAYS; d++) {
      for (const w of [a, b, ...restored]) orders(w, done);
      for (let h = 0; h < 24; h++) {
        for (const w of [a, b, ...restored]) stepHour(w, ruleBotHook);
        if (d === AT - 1 && h === 22) {
          expect(a.token.launchDay).toBeNull();
          save();
        }
        if (d === AT - 1 && h === 23) {
          expect(a.token.launchDay).toBe(AT);
          save();
        }
      }
      a.ledger.assertBalanced();
      const now = text(a);
      for (const w of [b, ...restored]) expect(text(w) === now).toBe(true);
    }
    expect(restored.length).toBe(2);
    const did = a.token.launch!.betaLocks!;
    for (const fd of [did.depositsFd, did.assetsFd, did.stakesFd, did.paperFd]) expect(fd).toBeGreaterThan(0);
    expect(did.bondsFd).toBeGreaterThanOrEqual(0);
    for (const type of ["trade_in", "scrap_truck", "pay_off_loan", "buy_asset_sale", "sell_fd"]) expect(done.has(type)).toBe(true);
  }, 600_000);
});

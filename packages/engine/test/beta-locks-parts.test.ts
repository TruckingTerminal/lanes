import { describe, expect, it } from "vitest";
import {
  addedSpaces, addTruck, businessWorthFd, countsWithRig, deliverOrders, hookedTrailer, itemPriceFd, monthlyFactory, openListings, parkingPriceFd, rentTrailer, rigParts, salesTaxOn, siteOf, sitePriceFd, stockWholesaleFd, tractorPrice, trailerPrice, trailerValue, truckValue, unhook, upgradesWorthFd, writeOffRig, yardWorthFd,
  type Action, type Business, type Company, type ItemKind, type Truck, type World,
} from "../src/index.js";
import { launchToken } from "../src/token.js";
import { act, ASSETS, BASE, brings, buyBusiness, buyer, buyRig, cash, cents, company, DAY, feeShare, LAUNCH, locked, setCash, world, worn } from "./beta-locks-cast.js";

/**
 * After a launch with token.launch.betaLocks.assets on, what is sold in parts and what is added to a thing: a rig bought whole
 * and its trailer sold alone, a dealership bought or opened since and its stock, and a truck's upgrades and fittings, a yard's
 * trailer spaces and a truck stop's parking spaces, added before the launch and after it (betaLocks.ts, trailers.ts
 * handRigBasis, assetSales.ts, items.ts buyItem, businesses.ts addParking, robbery.ts fitSecurity).
 */
const share = 1 - feeShare;
const RIG = { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false } as const;
const WHOLESALE = BASE.businesses.kinds.dealership.wholesaleShare;
const midnight = (w: World): World => {
  w.t = LAUNCH * DAY;
  launchToken(w);
  w.ledger.assertBalanced();
  return w;
};
const yard = (c: Company): Company => Object.assign(c, { yard: "small" });
const sellTruck = (w: World, c: Company, truck: Truck, askFd: number, to = yard(buyer(w))): void => {
  act(w, c, { type: "list_truck", truckId: truck.id, askFd, floorFd: askFd, stepFd: 0.01 });
  act(w, to, { type: "buy_listing", listingId: openListings(w).at(-1)!.id });
};
const sellTrailer = (w: World, c: Company, trailerId: number, askFd: number): void => {
  act(w, c, { type: "list_trailer", trailerId, askFd, floorFd: askFd, stepFd: 0.01 });
  act(w, yard(buyer(w)), { type: "buy_listing", listingId: openListings(w).at(-1)!.id });
};

describe("a rig bought whole after the launch with spend-only FD", () => {
  /** A company with one bought used from another company or new from the game's dealer, its cash then all free. */
  function owned(how: "used" | "new", levers: Record<string, unknown> = ASSETS): { w: World; c: Company; truck: Truck; paidFd: number } {
    const w = midnight(world(levers));
    const c = yard(company(w, "Later"));
    setCash(w, c, 500_000, 500_000);
    if (how === "used") buyRig(w, c);
    else {
      act(w, c, RIG);
      w.t = w.orders[0]!.dueDay * DAY;
      deliverOrders(w);
    }
    const truck = w.trucksByCompany.get(c.id)!.at(-1)!;
    const paidFd = how === "used" ? openAsk(w, truck) : tractorPrice(w, "workhorse") + trailerPrice(w, "van");
    setCash(w, c, 10_000);
    return { w, c, truck, paidFd };
  }
  const openAsk = (w: World, truck: Truck): number => w.listings.filter((l) => l.truckId === truck.id).at(-1)!.askFd;

  it.each(["used", "new"] as const)("%s: its tractor and its trailer share what was paid, and sold apart each brings its own part back spend-only", (how) => {
    const { w, c, truck, paidFd } = owned(how);
    const tr = hookedTrailer(w, truck)!;
    const [tractorPart, trailerPart] = [truck.lockedBasisFd!, tr.lockedBasisFd!];
    expect(tractorPart + trailerPart).toBeCloseTo(paidFd, 1);
    const [rigFd, trailerFd] = [truckValue(w, truck), trailerValue(w, tr)];
    if (how === "used") expect(trailerPart / paidFd).toBeCloseTo(trailerFd / rigFd, 6);
    unhook(w, truck);
    const alone = brings(w, c, () => sellTrailer(w, c, tr.id, trailerFd * 1.3));
    expect(alone.fd).toBeCloseTo(trailerFd * 1.3 * share, 1);
    expect(alone.spendOnly).toBeCloseTo(Math.min(alone.fd, trailerPart), 1);
    const tractor = brings(w, c, () => sellTruck(w, c, truck, (rigFd - trailerFd) * 1.3));
    expect(tractor.spendOnly).toBeCloseTo(Math.min(tractor.fd, tractorPart), 1);
  });

  it.each(["used", "new"] as const)("%s: sold whole it brings both parts back spend-only", (how) => {
    const { w, c, truck, paidFd } = owned(how);
    expect(brings(w, c, () => sellTruck(w, c, truck, truckValue(w, truck) * 1.4)).spendOnly).toBeCloseTo(paidFd, 1);
  });

  it("a trailer bought alone counts with the rig it is sold in", () => {
    const { w, c, truck, paidFd } = owned("used");
    const first = hookedTrailer(w, truck)!.lockedBasisFd!;
    setCash(w, c, 100_000, 100_000);
    act(w, c, { type: "buy_trailer", trailer: "reefer" });
    w.t = w.orders.at(-1)!.dueDay * DAY;
    deliverOrders(w);
    const reefer = w.trailers.at(-1)!;
    expect(reefer.lockedBasisFd).toBeCloseTo(trailerPrice(w, "reefer"), 1);
    act(w, c, { type: "swap_trailer", truckId: truck.id, trailerId: reefer.id });
    setCash(w, c, 10_000);
    expect(brings(w, c, () => sellTruck(w, c, truck, truckValue(w, truck) * 1.4)).spendOnly).toBeCloseTo(paidFd - first + trailerPrice(w, "reefer"), 1);
  });

  it("a tractor bought alone, with a trailer rented from the game's lessor on it: the basis is the tractor's, and the rental counts in no sale of it", () => {
    const w = midnight(world(ASSETS));
    const [seller, c] = [yard(company(w, "Seller")), yard(company(w, "Later"))];
    const truck = addTruck(w, seller, "owned", "workhorse", "van");
    Object.assign(truck, worn);
    unhook(w, truck);
    const worthFd = truckValue(w, truck);
    setCash(w, c, 500_000, 500_000);
    sellTruck(w, seller, truck, worthFd, c);
    const rental = hookedTrailer(w, truck) ?? rentTrailer(w, truck, "van");
    rental.lockedBasisFd = 5_000; // the lessor's trailers have none: set here to show that one would not count
    expect([rental.lease, rental.companyId, countsWithRig(w, rental)]).toEqual(["rental", c.id, false]);
    expect(rigParts(w, truck)).toEqual([{ basisFd: truck.lockedBasisFd, worthFd: truckValue(w, truck) }]);
    expect(truck.lockedBasisFd).toBeCloseTo(worthFd, 1);
    setCash(w, c, 10_000);
    const got = brings(w, c, () => sellTruck(w, c, truck, worthFd * 1.4));
    expect(got.fd).toBeGreaterThan(worthFd + 5_000);
    expect(got.spendOnly).toBeCloseTo(worthFd, 1);
  });

  it("in a world that launched without the switch, what was paid for a used rig stays the tractor's", () => {
    const { w, truck, paidFd } = owned("used", {});
    const tr = hookedTrailer(w, truck)!;
    expect([truck.lockedBasisFd, tr.lockedBasisFd ?? 0]).toEqual([expect.closeTo(paidFd, 1), 0]);
  });
});

describe("a dealership got after the launch with spend-only FD", () => {
  /** Sells every unit of its stock to other companies, one at a time, and gives what came back in all. */
  function sellOut(w: World, c: Company, b: Business): { fd: number; spendOnly: number } {
    return brings(w, c, () => {
      for (let i = 0; stockWholesaleFd(w, b) > 1 && i < 60; i++) {
        const tier = (Object.keys(b.stock.tractor) as (keyof typeof b.stock.tractor)[]).find((t) => b.stock.tractor[t] > 0);
        const trailer = (Object.keys(b.stock.trailer) as (keyof typeof b.stock.trailer)[]).find((t) => b.stock.trailer[t] > 0);
        const by = yard(buyer(w));
        const a = tier ? { ...RIG, tier, tractorOnly: true, dealershipId: b.id } : { type: "buy_trailer", trailer, dealershipId: b.id };
        act(w, by, a as Action);
      }
    });
  }

  it("bought from another company with its stock: what was paid is shared between the two by worth, and the stock sold unit by unit brings its part back", () => {
    const w = midnight(world(ASSETS));
    const first = company(w, "First");
    setCash(w, first, 3_000_000);
    const b = buyBusiness(w, first, "dealership", "DAL");
    const c = company(w, "Later");
    setCash(w, c, 3_000_000, 3_000_000);
    const [ownFd, stockFd] = [businessWorthFd(w, b), stockWholesaleFd(w, b)];
    const askFd = ownFd + stockFd;
    act(w, first, { type: "list_asset_sale", kind: "business", refId: b.id, askFd });
    act(w, c, { type: "buy_asset_sale", saleId: w.assetSales.at(-1)!.id });
    expect([b.lockedBasisFd, b.stockLockedFd]).toEqual([expect.closeTo(ownFd, 1), expect.closeTo(stockFd, 1)]);
    setCash(w, c, 1_000);
    const got = sellOut(w, c, b);
    expect(got.fd).toBeGreaterThan(stockFd);
    expect(got.spendOnly).toBeCloseTo(stockFd, 0);
    expect(b.stockLockedFd).toBeCloseTo(0, 2);
    act(w, c, { type: "list_asset_sale", kind: "business", refId: b.id, askFd: ownFd * 1.5 });
    const next = buyer(w);
    expect(brings(w, c, () => act(w, next, { type: "buy_asset_sale", saleId: w.assetSales.at(-1)!.id })).spendOnly).toBeCloseTo(ownFd + b.bondFd, 1); // its bond, posted in spend-only FD, comes back with it
  });

  it("opened new and stocked by the factory: the units bring back what was paid for them", () => {
    const w = midnight(world(ASSETS));
    const c = company(w, "Later");
    setCash(w, c, 4_000_000, 4_000_000);
    act(w, c, { type: "buy_business", kind: "dealership", hubId: "DAL" });
    const b = w.businesses.at(-1)!;
    const before = cash(w, c);
    monthlyFactory(w);
    const paidFd = before - cash(w, c);
    expect(paidFd).toBeGreaterThan(100_000);
    expect(b.stockLockedFd).toBeCloseTo(paidFd, 1);
    expect(paidFd).toBeCloseTo(stockWholesaleFd(w, b), 0);
    expect(WHOLESALE).toBeLessThan(1);
    setCash(w, c, 1_000);
    expect(sellOut(w, c, b).spendOnly).toBeCloseTo(paidFd, 0);
  });
});

describe("what is added to a thing before the launch", () => {
  it("a truck's upgrades: its basis is its value and what they cost new that day, and sold for that it brings spend-only FD", () => {
    for (const mods of [[], ["apu"], ["apu", "aero", "tires", "sleeper"]] as ItemKind[][]) {
      const w = world(ASSETS);
      const c = company(w, "Holder");
      setCash(w, c, 600_000);
      const truck = buyRig(w, c);
      for (const item of mods) act(w, c, { type: "buy_item", item, pay: "fd", truckId: truck.id } as Action);
      midnight(w);
      const tr = hookedTrailer(w, truck)!;
      const addsFd = mods.reduce((s, item) => s + itemPriceFd(w, item), 0);
      expect(upgradesWorthFd(w, truck)).toBeCloseTo(addsFd, 6);
      expect(truck.lockedBasisFd).toBeCloseTo(truckValue(w, truck) - trailerValue(w, tr) + addsFd, 4);
      expect(tr.lockedBasisFd).toBeCloseTo(trailerValue(w, tr), 4);
      setCash(w, c, 1_000);
      const got = brings(w, c, () => sellTruck(w, c, truck, truckValue(w, truck) + addsFd));
      expect(got.spendOnly).toBe(got.fd);
      expect(truck.lockedBasisFd! + tr.lockedBasisFd!).toBeCloseTo(0, 6); // sold at its worth, nothing stays on it
    }
  });

  it("sold for its value without them, an upgraded truck keeps the rest for its next owner", () => {
    const w = world(ASSETS);
    const c = company(w, "Holder");
    setCash(w, c, 600_000);
    const truck = buyRig(w, c);
    act(w, c, { type: "buy_item", item: "apu", pay: "fd", truckId: truck.id } as Action);
    midnight(w);
    sellTruck(w, c, truck, truckValue(w, truck));
    expect(truck.lockedBasisFd! + hookedTrailer(w, truck)!.lockedBasisFd!).toBeCloseTo(itemPriceFd(w, "apu") * share, 1);
  });

  it("a truck stop's spaces: its worth is the site's price and what its added spaces cost today, and a sale under that leaves the rest of its basis", () => {
    const w = world(ASSETS);
    const c = company(w, "Holder");
    setCash(w, c, 5_000_000);
    const site = w.sites.find((s) => s.open && s.businessId === 0)!;
    act(w, c, { type: "buy_business", kind: "truckStop", siteId: site.id });
    const b = w.businesses.at(-1)!;
    const bare = site.spaces;
    expect([addedSpaces(w, site), businessWorthFd(w, b)]).toEqual([0, sitePriceFd(w, site)]);
    for (let i = 0; i < 3; i++) act(w, c, { type: "add_parking", businessId: b.id });
    expect(addedSpaces(w, siteOf(w, b.site)!)).toBe(site.spaces - bare);
    const worthFd = sitePriceFd(w, site) + 3 * parkingPriceFd(w);
    expect(businessWorthFd(w, b)).toBeCloseTo(worthFd, 6);
    midnight(w);
    const basisFd = b.lockedBasisFd!;
    expect(basisFd).toBeGreaterThanOrEqual(worthFd - 0.01);
    const askFd = sitePriceFd(w, site); // the spaces for nothing
    act(w, c, { type: "list_asset_sale", kind: "business", refId: b.id, askFd });
    act(w, buyer(w), { type: "buy_asset_sale", saleId: w.assetSales.at(-1)!.id });
    expect(b.lockedBasisFd).toBeCloseTo((worthFd - askFd) * share, 1);
  });
});

describe("what is added to a thing after the launch", () => {
  interface Added {
    name: string;
    levers: Record<string, unknown>;
    /** The company has the thing, paid for in free FD, and nothing added to it. */
    get: (w: World, c: Company) => void;
    /** What it adds, each at its price today; `taxed`: with sales tax. */
    adds: Action[];
    prices: (w: World) => number[];
    taxed: boolean;
    basis: (w: World, c: Company) => number;
    worth: (w: World, c: Company) => number;
    sell: (w: World, c: Company, to: Company, askFd: number) => void;
  }
  const truckOf = (w: World, c: Company): Truck => w.trucksByCompany.get(c.id)!.at(-1)!;
  const stopOf = (w: World, c: Company): Business => w.businesses.find((b) => b.ownerId === c.id && b.kind === "truckStop")!;
  const saleOf = (w: World, c: Company, to: Company, kind: "yard" | "business", refId: number, askFd: number): void => {
    act(w, c, { type: "list_asset_sale", kind, refId, askFd });
    act(w, to, { type: "buy_asset_sale", saleId: w.assetSales.at(-1)!.id });
  };
  const TRUCK = {
    get: (w: World, c: Company) => void buyRig(w, c),
    basis: (w: World, c: Company) => (truckOf(w, c).lockedBasisFd ?? 0) + (hookedTrailer(w, truckOf(w, c))!.lockedBasisFd ?? 0),
    worth: (w: World, c: Company) => truckValue(w, truckOf(w, c)) + upgradesWorthFd(w, truckOf(w, c)),
    sell: (w: World, c: Company, to: Company, askFd: number) => sellTruck(w, c, truckOf(w, c), askFd, yard(to)),
  };
  const MODS: ItemKind[] = ["apu", "aero", "sleeper"];
  const ADDED: Added[] = [
    { name: "upgrades on a truck", levers: {}, ...TRUCK, adds: MODS.map((item) => ({ type: "buy_item", item, pay: "fd" }) as Action), prices: (w) => MODS.map((i) => itemPriceFd(w, i)), taxed: true },
    {
      name: "security fittings on a truck", levers: { "robbery.enabled": true }, ...TRUCK, taxed: false,
      adds: (["tracker", "locks", "camera"] as const).map((item) => ({ type: "fit_security", item }) as unknown as Action), prices: (w) => (["tracker", "locks", "camera"] as const).map((i) => w.cfg.security.items[i].fd),
    },
    {
      name: "trailer spaces at a yard", levers: {}, taxed: true,
      get: (w, c) => act(w, Object.assign(c, { yard: "none" }), { type: "buy_item", item: "yardSmall", pay: "fd" }),
      adds: [1, 2, 3].map(() => ({ type: "buy_item", item: "trailerSpace", pay: "fd" }) as Action), prices: (w) => [1, 2, 3].map(() => itemPriceFd(w, "trailerSpace")),
      basis: (_w, c) => c.yardLockedBasisFd ?? 0, worth: (w, c) => yardWorthFd(w, c), sell: (w, c, to, askFd) => saleOf(w, c, to, "yard", c.id, askFd),
    },
    {
      name: "parking spaces at a truck stop", levers: {}, taxed: true,
      get: (w, c) => act(w, c, { type: "buy_business", kind: "truckStop", siteId: w.sites.find((s) => s.open && s.businessId === 0)!.id }),
      adds: [1, 2, 3].map(() => ({ type: "add_parking" }) as unknown as Action), prices: (w) => [1, 2, 3].map(() => parkingPriceFd(w)),
      basis: (w, c) => stopOf(w, c).lockedBasisFd ?? 0, worth: (w, c) => businessWorthFd(w, stopOf(w, c)), sell: (w, c, to, askFd) => saleOf(w, c, to, "business", stopOf(w, c).id, askFd),
    },
  ];
  /** The company adds everything with `lockedFd` of 400,000 FD in cash spend-only; gives the spend-only FD that paid the prices, each before its tax. */
  function addAll(w: World, c: Company, a: Added, lockedFd: number): number {
    setCash(w, c, 400_000, lockedFd);
    let left = lockedFd;
    let paid = 0;
    const ids = a.name.includes("truck stop") ? { businessId: stopOf(w, c).id } : a.name.includes("yard") ? {} : { truckId: truckOf(w, c).id };
    a.adds.forEach((x, i) => {
      const price = a.prices(w)[i]!;
      act(w, c, { ...x, ...ids } as Action);
      const fromLocked = Math.min(left, price);
      paid += fromLocked;
      left -= fromLocked + Math.min(left - fromLocked, a.taxed ? salesTaxOn(w, price) : 0);
    });
    return paid;
  }
  const held = (a: Added, levers: Record<string, unknown> = ASSETS): { w: World; c: Company } => {
    const w = midnight(world({ ...levers, ...a.levers }));
    const c = yard(company(w, "Adds"));
    setCash(w, c, 3_000_000);
    a.get(w, c);
    expect(a.basis(w, c)).toBe(0);
    return { w, c };
  };

  describe.each(ADDED)("$name", (a) => {
    const total = (w: World): number => a.prices(w).reduce((s, fd) => s + fd, 0);

    it.each([["all spend-only", 1], ["all free", 0], ["part of each", 0.4]] as const)("bought with FD that is %s: the thing sold at, under and over its worth brings back spend-only what was paid for them so, and the rest free", (_mix, part) => {
      for (const times of [0.6, 1, 1.4]) {
        const { w, c } = held(a);
        const bareFd = a.worth(w, c);
        const addsFd = total(w);
        const lockedFd = addAll(w, c, a, part === 1 ? 400_000 : cents(addsFd * part));
        expect(lockedFd).toBeCloseTo(part === 1 ? addsFd : lockedFd, 1);
        expect(lockedFd > 0).toBe(part > 0);
        expect(a.basis(w, c)).toBeCloseTo(lockedFd, 1);
        const worthFd = a.worth(w, c);
        expect(worthFd).toBeCloseTo(bareFd + addsFd, 4);
        const bondFd = a.name.includes("yard") ? c.yardBondFd : a.name.includes("truck stop") ? stopOf(w, c).bondFd : 0; // posted in free FD, it comes back so
        setCash(w, c, 1_000);
        const askFd = worthFd * times;
        const next = buyer(w);
        const got = brings(w, c, () => a.sell(w, c, next, askFd));
        expect(got.fd).toBeCloseTo(askFd * share + bondFd, 1);
        expect(got.spendOnly).toBeCloseTo(Math.min(askFd * share, lockedFd), 1);
        const freePutInFd = bareFd + addsFd - lockedFd;
        expect(got.fd - got.spendOnly - bondFd).toBeLessThanOrEqual(freePutInFd + Math.max(0, askFd * share - worthFd) + 0.1);
        if (part === 0) expect([locked(w, c), a.basis(w, next)]).toEqual([0, 0]);
      }
    });

    it("all of it paid for in spend-only FD, the thing too: sold at its worth or under it, nothing comes back free, and over it no more than the price is over what was paid", () => {
      for (const times of [0.6, 1, 1.4]) {
        const { w, c } = held(a);
        const bareFd = a.worth(w, c);
        giveBasis(w, c, a, bareFd);
        addAll(w, c, a, 400_000);
        const bondFd = a.name.includes("yard") ? c.yardBondFd : a.name.includes("truck stop") ? stopOf(w, c).bondFd : 0;
        setCash(w, c, 1_000);
        const worthFd = a.worth(w, c);
        const got = brings(w, c, () => a.sell(w, c, buyer(w), worthFd * times));
        expect(got.fd - got.spendOnly - bondFd).toBeCloseTo(Math.max(0, worthFd * times * share - worthFd), 1);
      }
    });

    it("sold for less than was paid for them: the price comes back spend-only, and what it left goes to the next owner, who sells the thing at its worth", () => {
      const { w, c } = held(a);
      const lockedFd = addAll(w, c, a, 400_000);
      setCash(w, c, 1_000);
      const worthFd = a.worth(w, c);
      const askFd = cents(lockedFd * 0.3);
      const next = buyer(w);
      const got = brings(w, c, () => a.sell(w, c, next, askFd));
      expect(got.spendOnly).toBeCloseTo(askFd * share, 1);
      const leftFd = Math.min(lockedFd, worthFd * share) - askFd * share;
      expect(a.basis(w, next)).toBeCloseTo(leftFd, 1);
      setCash(w, next, 1_000);
      expect(brings(w, next, () => a.sell(w, next, buyer(w), worthFd)).spendOnly).toBeCloseTo(leftFd, 1);
    });

    it("in a world that launched without the switch they add nothing to the basis", () => {
      const { w, c } = held(a, {});
      addAll(w, c, a, 400_000);
      expect(a.basis(w, c)).toBe(0);
    });
  });
  /** The thing's basis is what it is worth, as of one paid for in spend-only FD. */
  function giveBasis(w: World, c: Company, a: Added, fd: number): void {
    if (a.name.includes("yard")) c.yardLockedBasisFd = fd;
    else if (a.name.includes("truck stop")) stopOf(w, c).lockedBasisFd = fd;
    else {
      const trailerFd = trailerValue(w, hookedTrailer(w, truckOf(w, c))!);
      hookedTrailer(w, truckOf(w, c))!.lockedBasisFd = trailerFd;
      truckOf(w, c).lockedBasisFd = fd - trailerFd;
    }
  }

  const ALL_MODS: ItemKind[] = ["apu", "aero", "tires", "sleeper"];
  /** Fits a truck with all four upgrades, or with the three security fittings; gives what they cost new. */
  const fitAll = (w: World, c: Company, truck: Truck, fittings = false): number => {
    const from = upgradesWorthFd(w, truck);
    if (fittings) for (const item of ["tracker", "locks", "camera"]) act(w, c, { type: "fit_security", item, truckId: truck.id } as Action);
    else for (const item of ALL_MODS) act(w, c, { type: "buy_item", item, pay: "fd", truckId: truck.id } as Action);
    return upgradesWorthFd(w, truck) - from;
  };
  const tradeIn = (w: World, c: Company, truck: Truck): void => {
    const lot = buyBusiness(w, buyer(w), "dealership", "HOU");
    act(w, c, { type: "trade_in", truckId: truck.id, dealershipId: lot.id });
  };

  it.each([["an upgrade", false], ["a security fitting", true]])("%s a company fits to a truck it leases from another adds nothing to the truck's basis: whatever it was paid with, a sale, a trade-in and an insurer's payout bring the owner the same free FD", (_name, fittings) => {
    /** What an owner's rig, bought in free FD, brings it on each way out, all of it added by the company that leased it and paid for as `paid` says. */
    const outcome = (paid: "spend-only" | "free" | "not added", way: string): { fd: number; spendOnly: number } => {
      const w = midnight(world({ ...ASSETS, "robbery.enabled": true }));
      const [owner, lessee] = [yard(company(w, "Owner")), yard(company(w, "Lessee"))];
      setCash(w, owner, 500_000);
      setCash(w, lessee, 500_000, paid === "spend-only" ? 500_000 : 0);
      const truck = buyRig(w, owner);
      act(w, owner, { type: "park_truck", truckId: truck.id });
      act(w, owner, { type: "offer_lease", truckId: truck.id, weeklyFd: 500, minWeeks: 4 });
      act(w, lessee, { type: "take_lease", offerId: w.leaseOffers.at(-1)!.id } as Action);
      expect([truck.companyId, truck.lessorId]).toEqual([lessee.id, owner.id]);
      if (paid !== "not added") {
        const had = locked(w, lessee);
        const addsFd = fitAll(w, lessee, truck, fittings);
        expect(addsFd).toBeGreaterThan(4_000);
        expect(had - locked(w, lessee) >= addsFd - 0.01).toBe(paid === "spend-only");
      }
      expect(truck.lockedBasisFd ?? 0).toBe(0);
      if (way === "an insurer's payout on the lease") return brings(w, owner, () => void writeOffRig(w, lessee, truck));
      w.t += 4 * 7 * DAY;
      act(w, lessee, { type: "return_lease", truckId: truck.id });
      expect([truck.companyId, truck.lessorId, truck.lockedBasisFd ?? 0]).toEqual([owner.id, 0, 0]);
      setCash(w, owner, 1_000);
      return brings(w, owner, () => {
        if (way === "a trade-in") tradeIn(w, owner, truck);
        else if (way === "an insurer's payout") writeOffRig(w, owner, truck);
        else sellTruck(w, owner, truck, truckValue(w, truck) + (way === "a sale at the worth" ? upgradesWorthFd(w, truck) : 0));
      });
    };
    for (const way of ["a sale at the worth", "a sale at the bare truck's worth", "a trade-in", "an insurer's payout", "an insurer's payout on the lease"]) {
      const [spendOnly, free, bare] = [outcome("spend-only", way), outcome("free", way), outcome("not added", way)];
      expect([way, spendOnly]).toEqual([way, free]);
      expect(spendOnly.spendOnly).toBe(0);
      if (way === "a sale at the worth") expect(spendOnly.fd).toBeGreaterThan(bare.fd + 3_000); // the price has them in it
      else expect([way, spendOnly]).toEqual([way, bare]); // the price leaves them out
    }
  });

  it("upgrades on a company's own truck, the truck bought in free FD and they in spend-only FD: a trade-in, whose offer leaves them out, brings back what was paid for them spend-only and the rest of the offer free", () => {
    const [upgraded, bare] = [true, false].map((adds) => {
      const w = midnight(world(ASSETS));
      const c = yard(company(w, "Owner"));
      setCash(w, c, 500_000);
      const truck = buyRig(w, c);
      setCash(w, c, 200_000, 200_000);
      const addsFd = adds ? fitAll(w, c, truck) : 0;
      expect(truck.lockedBasisFd ?? 0).toBeCloseTo(addsFd, 1);
      setCash(w, c, 1_000);
      const offerFd = truckValue(w, truck) * BASE.businesses.kinds.dealership.tradeInShare;
      const got = brings(w, c, () => tradeIn(w, c, truck));
      expect(got.fd).toBeCloseTo(offerFd, 1);
      expect(got.spendOnly).toBeCloseTo(addsFd, 1);
      expect(truck.lockedBasisFd! + hookedTrailer(w, truck)!.lockedBasisFd!).toBeCloseTo(0, 6); // nothing stays on it
      return { ...got, addsFd };
    }) as [{ fd: number; spendOnly: number; addsFd: number }, { fd: number; spendOnly: number; addsFd: number }];
    expect(upgraded.addsFd).toBeGreaterThan(30_000);
    expect(upgraded.fd).toBe(bare.fd);
    expect(bare.fd - (upgraded.fd - upgraded.spendOnly)).toBeCloseTo(upgraded.addsFd, 1); // that much less of it is free
  });

  it("on a truck leased from the game's lessor, which no company sells, they add nothing", () => {
    const w = midnight(world({ ...ASSETS, "robbery.enabled": true }));
    const c = yard(company(w, "Lessee"));
    setCash(w, c, 500_000);
    buyRig(w, c); // a company leases more with a truck of its own
    act(w, c, { type: "lease_truck", trailer: "van" });
    setCash(w, c, 300_000, 300_000);
    const truck = w.trucksByCompany.get(c.id)!.find((t) => t.lease === "lessor")!;
    act(w, c, { type: "buy_item", item: "apu", pay: "fd", truckId: truck.id } as Action);
    act(w, c, { type: "fit_security", item: "locks", truckId: truck.id } as Action);
    expect([truck.mods.apu, truck.security?.locks, truck.lockedBasisFd ?? 0]).toEqual([true, true, 0]);
  });

  it("trailer spaces at a yard the company had at the launch: its basis is its value that day and the spend-only FD paid for them since", () => {
    const w = world(ASSETS);
    const c = yard(company(w, "Holder"));
    midnight(w);
    const hadFd = c.yardLockedBasisFd!;
    expect(hadFd).toBeCloseTo(itemPriceFd(w, "yardSmall"), 2);
    const priceFd = itemPriceFd(w, "trailerSpace");
    setCash(w, c, 200_000, 200_000);
    act(w, c, { type: "buy_item", item: "trailerSpace", pay: "fd" });
    expect(c.yardLockedBasisFd).toBeCloseTo(hadFd + priceFd, 2);
    setCash(w, c, 200_000);
    act(w, c, { type: "buy_item", item: "trailerSpace", pay: "fd" });
    expect([c.trailerSpaces, c.yardLockedBasisFd]).toEqual([2, expect.closeTo(hadFd + priceFd, 2)]);
    setCash(w, c, 1_000);
    const askFd = yardWorthFd(w, c) * 1.5;
    expect(brings(w, c, () => saleOf(w, c, buyer(w), "yard", c.id, askFd)).spendOnly).toBeCloseTo(hadFd + priceFd, 1);
  });

  it("an upgrade on a truck with its purchase loan open: once the loan is repaid the tractor's basis is its worth with the upgrade, and the trailer's its own", () => {
    const w = midnight(world({ ...ASSETS, "equipmentFinance.purchase.loanKeepsLock": true }));
    const c = yard(company(w, "Borrower"));
    setCash(w, c, 700_000, 700_000);
    const truck = buyRig(w, c, true);
    act(w, c, { type: "buy_item", item: "sleeper", pay: "fd", truckId: truck.id } as Action);
    act(w, c, { type: "pay_off_loan", loanId: w.purchaseLoans.at(-1)!.id });
    const tr = hookedTrailer(w, truck)!;
    expect(tr.lockedBasisFd).toBeCloseTo(trailerValue(w, tr), 0);
    expect(truck.lockedBasisFd).toBeCloseTo(truckValue(w, truck) - trailerValue(w, tr) + itemPriceFd(w, "sleeper"), 0);
    setCash(w, c, 1_000);
    const got = brings(w, c, () => sellTruck(w, c, truck, truckValue(w, truck) + itemPriceFd(w, "sleeper")));
    expect(got.spendOnly).toBeCloseTo(got.fd, 1);
  });
});

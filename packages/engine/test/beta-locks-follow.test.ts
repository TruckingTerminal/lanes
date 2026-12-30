import { describe, expect, it } from "vitest";
import { applyLevers } from "@lanes/config";
import { neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import {
  assetsLocked, bill, billsFromBeforeLaunch, chargeHoldingCost, companyAccount, contractStakeAccount, dailyReceivables, dealerPrice, dealershipPrice, decodeWorld, deliverOrders, encodeWorld, formCompany, HOLDER_NPC_FACTOR, hook, hookedTrailer,
  itemPriceFd, launchToken, listPrice, lotPrice, newTrailer, openListings, partnerOf, rejectTender, saleLeavesFd, salesTaxOn, sitePriceFd, stockWholesaleFd, tractorPrice, trailerPrice, trailerValue, truckById, truckValue, unhook, weeklyContracts, workingCapital,
  writeOffRig, yardWorthFd,
  type Action, type AssetSale, type Business, type Company, type Contract, type Listing, type Load, type PurchaseLoan, type Trailer, type Truck, type World,
} from "../src/index.js";
import {
  act, ALL, ASSETS, BASE, brings, buyBusiness, buyer, buyRig, cash, cast, cents, company, DAY, DEPOSITS, feeShare, LAUNCH, launch, locked, net, OWN_STOCK, PAPER, sellAsset, sellRig, setCash, worn, world,
  type Cast,
} from "./beta-locks-cast.js";
import { testLoad } from "./engine-kit.js";
import { offerStaff, poolOf } from "../src/labor.js";
import { askingPay } from "../src/world.js";

/**
 * After a token launch with its switches on (token.launch.betaLocks, businesses.ownStockBasis; beta-locks.test.ts has what
 * each sets on the day): a company that owes others keeps what it owes, an invoice from before the launch cashed early, a
 * yard, a dealership's stock sold unit by unit, an owner's own rig sold whole, a truck on a purchase loan, a contract's
 * stake, and a basis that follows its thing from one company to the next.
 */
const WHOLESALE = BASE.businesses.kinds.dealership.wholesaleShare;
const RIG = { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false } as const;
const midnight = (w: World): World => {
  w.t = LAUNCH * DAY;
  launchToken(w);
  w.ledger.assertBalanced();
  return w;
};
/** An invoice of 30 days' terms, raised on game day `day`: `payer` 0 is a shipper of the game's. */
function invoice(w: World, payer: Company | null, payee: Company, amountFd: number, day: number, holder = payee.id): number {
  const id = w.nextReceivableId++;
  w.receivables.push({ id, payer: payer?.id ?? 0, ...(payer ? {} : { faucet: "faucet:npc_shipper" }), payeeId: payee.id, amountFd, dueDay: day + w.cfg.token.payment.termsDays, holder });
  return id;
}
/** Runs the invoices' due days and the weekly holding cost up to game day `to`, and gives the lowest cash a company saw. */
function runPaper(w: World, c: Company, to: number): number {
  let low = cash(w, c);
  for (let day = Math.floor(w.t / DAY); day <= to; day++) {
    w.t = day * DAY;
    dailyReceivables(w);
    if (day % 7 === 0) chargeHoldingCost(w);
    low = Math.min(low, cash(w, c));
  }
  w.ledger.assertBalanced();
  return low;
}

describe("betaLocks.paper: a company that owes others at the launch", () => {
  /** A company with `due` FD of shippers' invoices and `owes` FD of its own to a carrier, each in ten parts over the last month. */
  function owing(levers: Record<string, unknown>, due: number, owes: number, fd = 200_000) {
    const w = world(levers);
    const c = company(w, "Warehouse");
    const carrier = company(w, "Carrier");
    setCash(w, c, fd);
    for (let i = 0; i < 10; i++) {
      const day = LAUNCH - 30 + 3 * i;
      invoice(w, null, c, due / 10, day);
      invoice(w, c, carrier, owes / 10, day);
    }
    midnight(w);
    return { w, c, carrier };
  }

  it("keeps what it owes over its working capital, spend-only, up to what the game's payers had just paid it", () => {
    for (const [due, owes, kept] of [[90_000, 60_000, 60_000], [60_000, 90_000, 60_000], [50_000, 0, 0], [0, 40_000, 0]] as const) {
      const [x, off] = [owing(PAPER, due, owes), owing({}, due, owes)];
      const wc = workingCapital(x.w, x.c);
      expect(cash(off.w, off.c)).toBeCloseTo(wc, 1);
      expect(cash(x.w, x.c)).toBeCloseTo(wc + kept, 1);
      expect(locked(x.w, x.c)).toBe(cash(x.w, x.c));
      expect(x.w.token.launch!.betaLocks!.paperFd).toBe(due);
      expect(x.w.receivables.reduce((s, r) => s + r.amountFd, 0)).toBeCloseTo(owes, 6); // what it owes keeps its due days
    }
  });

  it("a month on it is short of a launch without the switch only by the invoices over its bills", () => {
    for (const [due, owes] of [[99_230, 94_392], [57_983, 51_927], [40_000, 70_000]] as const) {
      const [on, off] = [owing(PAPER, due, owes), owing({}, due, owes)];
      runPaper(on.w, on.c, LAUNCH + 34);
      runPaper(off.w, off.c, LAUNCH + 34);
      expect(on.w.receivables).toEqual([]);
      expect(cash(on.w, on.c)).toBeGreaterThanOrEqual(cash(off.w, off.c) - Math.max(0, due - owes) - 0.01);
      expect(cash(on.w, on.carrier)).toBeGreaterThanOrEqual(cash(off.w, off.carrier) - 0.01);
    }
  });

  it("a cash balance under what it would keep is kept whole", () => {
    const x = owing(PAPER, 30_000, 80_000, 10_000);
    expect(cash(x.w, x.c)).toBeCloseTo(40_000, 2);
    expect(locked(x.w, x.c)).toBe(cash(x.w, x.c));
  });

  it("the weekly holding cost leaves the FD of those bills alone, and takes its share of the rest", () => {
    const x = owing(PAPER, 90_000, 60_000);
    const { w, c } = x;
    expect(billsFromBeforeLaunch(w)).toEqual(new Map([[c.id, 60_000]]));
    const charge = (): number => Math.abs(brings(w, c, () => chargeHoldingCost(w)).fd);
    expect(charge()).toBe(0);
    setCash(w, c, cash(w, c) + 10_000);
    expect(charge()).toBeCloseTo(BASE.holdingCost.weeklyRate * 10_000, 1);
    // A bill run up since the launch isn't left out, and neither is one in a world that launched without the switch.
    setCash(w, c, workingCapital(w, c) + 60_000);
    invoice(w, c, x.carrier, 25_000, LAUNCH);
    expect(charge()).toBe(0);
    setCash(w, c, workingCapital(w, c) + 85_000);
    expect(charge()).toBeCloseTo(BASE.holdingCost.weeklyRate * 25_000, 1);
    const off = owing({}, 90_000, 60_000);
    expect(billsFromBeforeLaunch(off.w).size).toBe(0);
    setCash(off.w, off.c, workingCapital(off.w, off.c) + 60_000);
    expect(brings(off.w, off.c, () => chargeHoldingCost(off.w)).fd).toBeCloseTo(-BASE.holdingCost.weeklyRate * 60_000, 1);
  });

  it("what a person's brokerage owes the same person's carrier is paid at the launch as far as its cash goes, and the rest stays open", () => {
    for (const fd of [500_000, 3_000]) {
      const [on, off] = [PAPER, {}].map((levers) => {
        const w = world(levers);
        const c = company(w, "Owner");
        setCash(w, c, 400_000);
        act(w, c, { type: "form_brokerage", name: "Owner Freight", capitalFd: 100_000 });
        const b = partnerOf(w, c)!;
        const other = company(w, "Carrier");
        setCash(w, b, fd);
        const own = invoice(w, b, c, 20_000, LAUNCH - 10);
        const owed = invoice(w, b, other, 15_000, LAUNCH - 10);
        invoice(w, null, b, 8_000, LAUNCH - 10);
        midnight(w);
        const left = (id: number) => w.receivables.find((r) => r.id === id)?.amountFd ?? 0;
        return { w, c, b, own: left(own), owed: left(owed) };
      }) as [{ w: World; c: Company; b: Company; own: number; owed: number }, { w: World; c: Company; b: Company; own: number; owed: number }];
      expect([off.own, off.owed]).toEqual([20_000, 15_000]);
      expect([on.own, on.owed]).toEqual([fd === 500_000 ? 0 : 9_000, 15_000]);
      expect(on.w.token.launch!.betaLocks!.paperFd).toBe(8_000 + 20_000 - on.own);
      expect(cash(on.w, on.c)).toBeCloseTo(workingCapital(on.w, on.c), 1); // the carrier was paid as cash of that day, reset with the rest
      expect(cash(on.w, on.b)).toBeCloseTo(fd === 500_000 ? workingCapital(on.w, on.b) + 8_000 : 0, 1);
      expect(locked(on.w, on.b)).toBe(cash(on.w, on.b));
    }
  });
});

describe("betaLocks.paper: cash now", () => {
  /** A carrier with two invoices a brokerage owes it, one of the day before the launch and one of the launch day, cashed on the day after. */
  function cashed(levers: Record<string, unknown>, day: number): { fd: number; spendOnly: number } {
    const w = world({ "token.payment.cashNow.enabled": true, ...levers });
    const c = company(w, "Carrier");
    const owner = company(w, "Owner");
    setCash(w, owner, 400_000);
    act(w, owner, { type: "form_brokerage", name: "Owner Freight", capitalFd: 100_000 });
    const early = invoice(w, partnerOf(w, owner)!, c, 10_000, LAUNCH - 1);
    midnight(w);
    const id = day < LAUNCH ? early : invoice(w, partnerOf(w, owner)!, c, 10_000, LAUNCH);
    w.t = (LAUNCH + 1) * DAY;
    setCash(w, c, 1_000);
    const got = brings(w, c, () => act(w, c, { type: "cash_invoice", receivableId: id }));
    expect(w.receivables.find((r) => r.id === id)!.holder).toBe(HOLDER_NPC_FACTOR);
    return got;
  }

  it("an invoice from before the launch brings spend-only FD, one raised since brings free FD, and without the switch both bring free FD", () => {
    const before = cashed(PAPER, LAUNCH - 1);
    expect(before.fd).toBeCloseTo(10_000 * (1 - BASE.token.payment.cashNow.spotPct - 2 * BASE.token.payment.cashNow.agingPerDay), 2);
    expect(before.spendOnly).toBe(before.fd); // the fee came out of the spend-only FD too
    expect(cashed(ALL, LAUNCH - 1)).toEqual(before);
    for (const levers of [PAPER, ASSETS, {}]) expect(cashed(levers, LAUNCH).spendOnly).toBe(0);
    for (const levers of [ASSETS, {}]) expect(cashed(levers, LAUNCH - 1)).toEqual({ fd: before.fd, spendOnly: 0 });
  });

  it("an invoice a shipper of the game's owes on 15 days' terms, raised since the launch, brings free FD", () => {
    const w = world({ "token.payment.cashNow.enabled": true, ...PAPER });
    const c = company(w, "Carrier");
    midnight(w);
    w.t = (LAUNCH + 3) * DAY;
    bill(w, { payer: 0, faucet: "faucet:npc_shipper", payee: c, amountFd: 10_000, ref: "test", termsDays: 15 });
    const r = w.receivables.at(-1)!;
    expect([r.payer, r.holder, r.dueDay]).toEqual([0, c.id, LAUNCH + 18]);
    w.t = (LAUNCH + 4) * DAY;
    setCash(w, c, 1_000);
    const got = brings(w, c, () => act(w, c, { type: "cash_invoice", receivableId: r.id }));
    expect(got.fd).toBeGreaterThan(8_000);
    expect(got.spendOnly).toBe(0);
  });

  it("a company in the red that cashes one owes the rest of the lock", () => {
    const w = world({ "token.payment.cashNow.enabled": true, ...PAPER });
    const [c, owner] = [company(w, "Carrier"), company(w, "Owner")];
    setCash(w, owner, 400_000);
    act(w, owner, { type: "form_brokerage", name: "Owner Freight", capitalFd: 100_000 });
    const id = invoice(w, partnerOf(w, owner)!, c, 10_000, LAUNCH - 1);
    midnight(w);
    setCash(w, c, -4_000);
    act(w, c, { type: "cash_invoice", receivableId: id });
    expect(locked(w, c)).toBe(cash(w, c));
    w.ledger.post(w.t, "faucet:npc_shipper", companyAccount(c.id), 20_000, "test");
    // The 4,000 it was short of came out of what came in next; the fee had taken its part of the rest.
    expect(locked(w, c)).toBeCloseTo(10_000 * (1 - BASE.token.payment.cashNow.spotPct - BASE.token.payment.cashNow.agingPerDay), 2);
  });
});

describe("betaLocks.assets: a yard", () => {
  for (const [yard, item, spaces] of [["small", "yardSmall", 0], ["large", "yardLarge", 4]] as const) {
    it(`${yard}${spaces ? ` with ${spaces} more trailer spaces` : ""}: its price new, the spaces with it, is its basis, never under one it has, and it sells for spend-only FD up to that`, () => {
      const at = (levers: Record<string, unknown>, basis = 0) => {
        const w = world(levers);
        const c = company(w, "Yard");
        Object.assign(c, { yard, trailerSpaces: spaces, yardLockedBasisFd: basis });
        return { w: midnight(w), c };
      };
      const x = at(ASSETS);
      const worth = itemPriceFd(x.w, item) + spaces * itemPriceFd(x.w, "trailerSpace");
      expect(yardWorthFd(x.w, x.c)).toBe(worth);
      expect(x.c.yardLockedBasisFd).toBeCloseTo(worth, 6);
      expect(x.w.token.launch!.betaLocks!.assetsFd).toBeCloseTo(worth, 1);
      expect(at(ASSETS, worth * 2).c.yardLockedBasisFd).toBe(worth * 2);
      for (const [levers, share] of [[ASSETS, 1], [{}, 0]] as const) {
        const y = at(levers);
        const askFd = worth * 1.5;
        act(y.w, y.c, { type: "list_asset_sale", kind: "yard", refId: y.c.id, askFd });
        const next = buyer(y.w);
        const got = brings(y.w, y.c, () => act(y.w, next, { type: "buy_asset_sale", saleId: y.w.assetSales.at(-1)!.id }));
        expect(got.fd).toBeCloseTo(askFd * (1 - feeShare), 1);
        expect(got.spendOnly).toBeCloseTo(worth * share, 1);
        expect([next.yard, next.yardLockedBasisFd, y.c.yardLockedBasisFd ?? 0]).toEqual([yard, 0, 0]);
      }
    });
  }

  it("a company without one has none", () => {
    const w = world(ASSETS);
    const c = company(w, "None");
    midnight(w);
    expect(c.yardLockedBasisFd ?? 0).toBe(0);
    expect(w.token.launch!.betaLocks!.assetsFd).toBe(0);
  });
});

describe("betaLocks.assets: a business", () => {
  const TAX = 1 + salesTaxOn(world(), 1_000) / 1_000;
  type Kind = "shop" | "truckStop";
  /** A business bought new from the game before the launch, or from another company at `times` its price new. */
  function bought(levers: Record<string, unknown>, kind: Kind, times: number | null) {
    const w = world(levers);
    const [first, c] = [company(w, "First"), company(w, "Second")];
    for (const x of [first, c]) setCash(w, x, 5_000_000);
    const by = times === null ? c : first;
    const site = w.sites.find((s) => s.open && s.businessId === 0)!;
    act(w, by, kind === "shop" ? { type: "buy_business", kind, hubId: "HOU" } : { type: "buy_business", kind, siteId: site.id });
    const b = w.businesses.at(-1)!;
    const worth = kind === "shop" ? priceNew(w, kind) : sitePriceFd(w, site);
    if (times !== null) sold({ w } as Cast, first, c, "business", b.id, worth * times);
    expect([b.ownerId, b.lockedBasisFd ?? 0]).toEqual([c.id, 0]);
    midnight(w);
    return { w, c, b, worth };
  }
  const CASES: [name: string, kind: Kind, times: number | null, basis: number][] = [
    ["bought new from the game", "shop", null, TAX],
    ["bought from another company at a tenth of its price new", "shop", 0.1, 1],
    ["bought from another company at 1.4 times its price new", "shop", 1.4, 1.4 * TAX],
    ["a truck stop bought new from the game", "truckStop", null, TAX],
    ["a truck stop bought from another company at a tenth of its price new", "truckStop", 0.1, 1],
  ];
  for (const [name, kind, times, share] of CASES) {
    it(`${name}: its basis is what it costs new or what was paid for it, the higher, and sold at its worth it brings spend-only FD`, () => {
      for (const levers of [ASSETS, {}]) {
        const { w, c, b, worth } = bought(levers, kind, times);
        const on = levers === ASSETS ? 1 : 0;
        expect(b.lockedBasisFd ?? 0).toBeCloseTo(worth * share * on, 1);
        if (on) expect(w.token.launch!.betaLocks!.assetsFd).toBeCloseTo(worth * share, 1);
        const got = brings(w, c, () => void sold({ w } as Cast, c, buyer(w), "business", b.id, worth));
        expect(got.fd).toBeCloseTo(worth * (1 - feeShare), 1);
        expect(got.spendOnly).toBe(got.fd * on);
        expect(b.lockedBasisFd).toBe(0);
      }
    });
  }

  it("sold at twice its worth, it brings spend-only FD up to its basis and free FD over it", () => {
    for (const [, kind, times, share] of CASES) {
      const { w, c, b, worth } = bought(ASSETS, kind, times);
      const got = brings(w, c, () => void sold({ w } as Cast, c, buyer(w), "business", b.id, worth * 2));
      expect(got.fd).toBeCloseTo(worth * 2 * (1 - feeShare), 1);
      expect(got.spendOnly).toBeCloseTo(worth * share, 1);
    }
  });
});

/** Buys a unit of a dealership's stock for another company and gives what it brought the owner. */
const buyUnit = (x: { w: World; c: Company; dealership: Business }, a: Record<string, unknown>, by: Company = Object.assign(buyer(x.w), { yard: "small" })) =>
  brings(x.w, x.c, () => act(x.w, by, { ...(a.type === "buy_trailer" ? {} : RIG), ...a, dealershipId: x.dealership.id } as Action));

describe("betaLocks.assets: a dealership's stock", () => {
  const MIXED = [
    { tier: "flagship", tractorOnly: true }, { type: "buy_trailer", trailer: "van" }, {}, { tier: "workhorse", tractorOnly: true }, {}, // 1 flagship, 3 workhorses and 3 vans
  ];

  it("sold unit by unit to other companies, brings its owner the whole basis as spend-only FD, each unit the share an owner's own unit takes", () => {
    const x = launch(cast(ALL));
    const basis = x.dealership.stockLockedFd!;
    let spendOnly = 0;
    for (const a of MIXED) {
      const own = launch(cast(ALL)); // the same unit taken by its owner, from the stock as it stands
      Object.assign(own.dealership, { stock: structuredClone(x.dealership.stock), stockLockedFd: x.dealership.stockLockedFd });
      setCash(own.w, own.c, 1_000_000);
      act(own.w, own.c, { ...(a.type ? {} : RIG), ...a, dealershipId: own.dealership.id } as Action);
      const got = buyUnit(x, a);
      expect(got.spendOnly).toBeCloseTo(own.w.orders.at(-1)!.lockedPaidFd!, 1);
      expect(got.fd).toBeGreaterThan(got.spendOnly);
      expect(x.dealership.stockLockedFd).toBeCloseTo(own.dealership.stockLockedFd!, 4);
      expect(x.w.orders.at(-1)!.lockedPaidFd).toBe(0); // paid for with free FD, and nothing left of the share
      expect(x.w.orders.at(-1)!.launchBasis).toBeUndefined();
      spendOnly += got.spendOnly;
    }
    expect(spendOnly).toBeCloseTo(basis, 0);
    expect(x.dealership.stockLockedFd).toBeCloseTo(0, 6);
  });

  it("a share over the price stays with the units left, and with none left nothing stays", () => {
    const x = launch(cast(ASSETS));
    Object.assign(x.dealership.stock.tractor, { workhorse: 2, flagship: 0 });
    x.dealership.stock.trailer.van = 0;
    const price = dealershipPrice(x.w, x.dealership, 0, "tractor", "workhorse", "van");
    x.dealership.stockLockedFd = 2 * price + 10_000; // as of stock restocked with spend-only FD at a higher price
    const one = buyUnit(x, { tractorOnly: true });
    expect(one).toEqual({ fd: cents(price), spendOnly: cents(price) });
    expect(x.dealership.stockLockedFd).toBeCloseTo(price + 10_000, 2);
    expect(buyUnit(x, { tractorOnly: true })).toEqual(one);
    expect(x.dealership.stockLockedFd).toBe(0);
    // The last tractor and the last trailer sold as one rig: a rig is two units, so none is left.
    x.dealership.stock.tractor.workhorse = x.dealership.stock.trailer.van = 1;
    const rigFd = dealershipPrice(x.w, x.dealership, 0, "rig", "workhorse", "van");
    x.dealership.stockLockedFd = rigFd + 10_000;
    expect(buyUnit(x, {})).toEqual({ fd: cents(rigFd), spendOnly: cents(rigFd) });
    expect(x.dealership.stockLockedFd).toBe(0);
  });

  it("in a world that launched without the switch, a unit's share is the stock's basis over its units", () => {
    const x = launch(cast(OWN_STOCK));
    x.dealership.stockLockedFd = 70_000;
    expect(buyUnit(x, { tier: "flagship", tractorOnly: true }).spendOnly).toBeCloseTo(10_000, 2);
    expect(x.dealership.stockLockedFd).toBeCloseTo(60_000, 2);
  });

  it("a rig its owner takes from the stock and sells whole brings back its whole share as spend-only FD, and so does one hooked to a trailer taken alone", () => {
    const unit = (w: World) => WHOLESALE * (tractorPrice(w, "workhorse") + trailerPrice(w, "van"));
    const take = (x: Cast, a: Action): Truck => {
      setCash(x.w, x.c, 200_000);
      act(x.w, x.c, a);
      x.w.t = Math.max(...x.w.orders.map((o) => o.dueDay)) * DAY;
      deliverOrders(x.w);
      return x.w.trucksByCompany.get(x.c.id)!.at(-1)!;
    };
    const x = launch(cast(ALL));
    const truck = take(x, { ...RIG, dealershipId: x.dealership.id });
    expect(hookedTrailer(x.w, truck)!.launchBasis).toBe(true);
    const got = brings(x.w, x.c, () => sellRig(x, truck, truckValue(x.w, truck) * 1.4));
    expect(got.spendOnly).toBeCloseTo(unit(x.w), 1);
    expect(got.fd).toBeGreaterThan(got.spendOnly);
    // A trailer and a tractor taken each alone.
    const y = launch(cast(ALL));
    const tractor = take(y, { ...RIG, tractorOnly: true, dealershipId: y.dealership.id });
    take(y, { type: "buy_trailer", trailer: "van", dealershipId: y.dealership.id });
    const tr = y.w.trailers.at(-1)!;
    expect([tr.launchBasis, tr.lockedBasisFd]).toEqual([true, expect.closeTo(WHOLESALE * trailerPrice(y.w, "van"), 2)]);
    if (hookedTrailer(y.w, tractor)) unhook(y.w, tractor);
    hook(y.w, tractor, tr);
    expect(brings(y.w, y.c, () => sellRig(y, tractor, truckValue(y.w, tractor) * 1.4)).spendOnly).toBeCloseTo(unit(y.w), 1);
    // Where the launch ran without `assets`, the trailer keeps its own part, as a trailer bought new does.
    const z = launch(cast(OWN_STOCK));
    z.dealership.stockLockedFd = stockWholesaleFd(z.w, z.dealership);
    const rig = take(z, { ...RIG, dealershipId: z.dealership.id });
    expect([z.w.orders.length, hookedTrailer(z.w, rig)!.launchBasis]).toEqual([0, undefined]);
    expect(brings(z.w, z.c, () => sellRig(z, rig, truckValue(z.w, rig) * 1.4)).spendOnly).toBeCloseTo(WHOLESALE * tractorPrice(z.w, "workhorse"), 1);
  });
});

describe("betaLocks.assets: a truck on a purchase loan", () => {
  /** A company with a used rig bought on a loan, which owes `owed` at the launch, and the basis the tractor and trailer had. */
  function financed(owed: number, had: [number, number] = [0, 0]) {
    const w = world(ASSETS);
    const c = company(w, "Borrower");
    setCash(w, c, 400_000);
    const truck = buyRig(w, c, true);
    const loan = w.purchaseLoans.at(-1)!;
    loan.principalFd = owed;
    const tr = hookedTrailer(w, truck)!;
    [truck.lockedBasisFd, tr.lockedBasisFd] = had;
    midnight(w);
    const tractorFd = truckValue(w, { ...truck, trailerId: 0 });
    return { w, c, truck, loan, tr, tractorFd, trailerFd: trailerValue(w, tr) };
  }

  it("its basis is its value less what is owed that day, the tractor's first and then the trailer's, never under one it has", () => {
    const { tractorFd, trailerFd } = financed(0);
    for (const [owed, tractor, trailer] of [
      [0, tractorFd, trailerFd], [40_000, tractorFd - 40_000, trailerFd], [tractorFd + 5_000, 0, trailerFd - 5_000], [tractorFd + trailerFd + 9_000, 0, 0],
    ] as const) {
      const x = financed(owed);
      expect(x.truck.lockedBasisFd).toBeCloseTo(tractor, 6);
      expect(x.tr.lockedBasisFd).toBeCloseTo(trailer, 6);
      expect(x.w.token.launch!.betaLocks!.assetsFd).toBeCloseTo(tractor + trailer, 1);
      const y = financed(owed, [tractorFd * 0.75, trailerFd * 0.75]);
      expect(y.truck.lockedBasisFd).toBeCloseTo(Math.max(tractor, tractorFd * 0.75), 6);
      expect(y.tr.lockedBasisFd).toBeCloseTo(Math.max(trailer, trailerFd * 0.75), 6);
    }
  });

  it("sold for its value that day, the sale pays its loan, none of the company's own free FD goes to it, and the company's cash is what it had with the value, less what was owed, and the loan's stake", () => {
    const x = financed(60_000);
    const askFd = (x.tractorFd + x.trailerFd) / (1 - feeShare); // so the seller gets its value
    setCash(x.w, x.c, 100_000);
    const [loanFd, stakeFd] = [x.loan.principalFd, x.loan.stakeFd];
    act(x.w, x.c, { type: "list_truck", truckId: x.truck.id, askFd, floorFd: askFd, stepFd: 0.01 });
    act(x.w, buyer(x.w), { type: "buy_listing", listingId: openListings(x.w).at(-1)!.id });
    expect(x.loan.status).toBe("repaid");
    expect(x.w.ledger.free(companyAccount(x.c.id))).toBeGreaterThanOrEqual(100_000 - 0.01); // no free FD of the company's own went to the loan
    expect(cash(x.w, x.c)).toBeCloseTo(100_000 + x.tractorFd + x.trailerFd - loanFd + stakeFd, 0);
  });

  it("one on order gets its price less what is owed on it, and one paid for in full its whole price", () => {
    for (const finance of [true, false]) {
      const w = world(ASSETS);
      const c = company(w, "Borrower");
      setCash(w, c, 1_000_000);
      act(w, c, { ...RIG, finance });
      const owed = finance ? w.purchaseLoans.at(-1)!.principalFd : 0;
      expect(owed > 0).toBe(finance);
      midnight(w);
      const order = w.orders[0]!;
      expect(order.lockedPaidFd).toBeCloseTo(dealerPrice(w, order) - owed, 6);
    }
  });
});

describe("betaLocks.assets: what is ordered, and how a trailer counts with its rig", () => {
  it("a used truck on order has the used lot's price as its basis, and a trailer ordered alone its price new and counts with the rig that pulls it", () => {
    const w = world(ASSETS);
    const c = company(w, "Orders");
    setCash(w, c, 1_000_000);
    c.yard = "small";
    act(w, c, { ...RIG, used: true });
    act(w, c, { type: "buy_trailer", trailer: "reefer" });
    midnight(w);
    const [used, alone] = w.orders;
    expect(used!.lockedPaidFd).toBeCloseTo(lotPrice(w, "workhorse", "van"), 6);
    expect(used!.lockedPaidFd).toBeLessThan(listPrice(w, "rig", "workhorse", "van"));
    expect(alone!.lockedPaidFd).toBeCloseTo(trailerPrice(w, "reefer"), 6);
    w.t = Math.max(used!.dueDay, alone!.dueDay) * DAY;
    deliverOrders(w);
    const reefer = w.trailers.find((t) => t.companyId === c.id && t.type === "reefer")!;
    expect([reefer.launchBasis, reefer.lockedBasisFd]).toEqual([true, expect.closeTo(trailerPrice(w, "reefer"), 6)]);
  });

  it("a rig bought new after the launch with spend-only FD and sold whole or written off brings what it brings without the switch: its trailer's part stays its own", () => {
    const ends = [ASSETS, {}].map((levers) => {
      const w = midnight(world(levers));
      const c = company(w, "Later");
      setCash(w, c, 800_000, 800_000);
      act(w, c, RIG);
      act(w, c, RIG);
      w.t = w.orders.at(-1)!.dueDay * DAY;
      deliverOrders(w);
      const [truck, second] = w.trucksByCompany.get(c.id)! as [Truck, Truck];
      const tr = hookedTrailer(w, truck)!;
      expect(tr.lockedBasisFd).toBeGreaterThan(0);
      expect(tr.launchBasis).toBeUndefined();
      const tractorFd = truck.lockedBasisFd!;
      setCash(w, c, 0);
      const askFd = truckValue(w, truck) * 1.4;
      const got = brings(w, c, () => {
        act(w, c, { type: "list_truck", truckId: truck.id, askFd, floorFd: askFd, stepFd: 0.01 });
        act(w, buyer(w), { type: "buy_listing", listingId: openListings(w).at(-1)!.id });
      });
      expect(got.spendOnly).toBeCloseTo(tractorFd, 1);
      // And the insurer's payout for one written off.
      const paid = brings(w, c, () => void writeOffRig(w, c, second));
      expect(paid.fd).toBeGreaterThan(tractorFd);
      expect(paid.spendOnly).toBeCloseTo(tractorFd, 1);
      return [got, paid];
    });
    expect(ends[0]).toEqual(ends[1]);
  });

  it("a launch with `paper` alone marks nothing it delivers later, and a rig on order at it brings free FD", () => {
    const x = cast(PAPER);
    setCash(x.w, x.c, 1_000_000);
    act(x.w, x.c, RIG);
    launch(x);
    expect(assetsLocked(x.w)).toBe(false);
    const order = x.w.orders[0]!;
    order.lockedPaidFd = 50_000; // as of an order paid partly with spend-only FD
    x.w.t = order.dueDay * DAY;
    deliverOrders(x.w);
    const truck = x.w.trucksByCompany.get(x.c.id)!.at(-1)!;
    expect(hookedTrailer(x.w, truck)!.launchBasis).toBeUndefined();
    const got = brings(x.w, x.c, () => sellRig(x, truck, truckValue(x.w, truck) * 1.4));
    expect(got.spendOnly).toBeCloseTo((50_000 * tractorPrice(x.w, "workhorse")) / (tractorPrice(x.w, "workhorse") + trailerPrice(x.w, "van")), 1);
  });

  it("a trailer's mark ends when it is traded in with its rig or sold alone at its worth", () => {
    const x = launch(cast(ASSETS));
    const other = buyer(x.w);
    const lot = buyBusiness(x.w, other, "dealership", "HOU");
    lot.stockLockedFd = 0;
    // The offer is under what the rig is worth, so part of the basis stays on it; a rig already at a low basis leaves none.
    x.rig.lockedBasisFd = x.trailer.lockedBasisFd = 1_000;
    act(x.w, x.c, { type: "trade_in", truckId: x.rig.id, dealershipId: lot.id });
    expect([x.trailer.launchBasis, x.trailer.lockedBasisFd, x.rig.lockedBasisFd]).toEqual([undefined, 0, 0]);
    const ask = trailerValue(x.w, x.spare);
    act(x.w, x.c, { type: "list_trailer", trailerId: x.spare.id, askFd: ask, floorFd: ask, stepFd: 0.01 });
    act(x.w, Object.assign(buyer(x.w), { yard: "small" }), { type: "buy_listing", listingId: openListings(x.w).find((l) => l.trailerId === x.spare.id)!.id });
    expect([x.spare.launchBasis, x.spare.lockedBasisFd]).toEqual([undefined, 0]);
  });
});

/**
 * One thing on its way from the holder to a second company and a third: what is sold, each time for `askFd`, and what its
 * basis is. `worth`: what the engine counts it at on the day.
 */
interface Chain {
  name: string;
  basis: (x: Cast) => number;
  worth: (x: Cast) => number;
  sell: (x: Cast, from: Company, to: Company, askFd: number) => Listing | AssetSale;
  /** Puts it up for sale, unsold. */
  list: (x: Cast, askFd: number) => Listing | AssetSale;
}
const listed = (x: Cast, from: Company, to: Company, a: Action): Listing => {
  act(x.w, from, a);
  const l = openListings(x.w).at(-1)!;
  act(x.w, to, { type: "buy_listing", listingId: l.id });
  return l;
};
/** Puts a thing the holder has up for sale. */
const upFor = (x: Cast, a: Action): Listing | AssetSale => {
  act(x.w, x.c, a);
  return a.type === "list_asset_sale" ? x.w.assetSales.at(-1)! : openListings(x.w).at(-1)!;
};
const sold = (x: Cast, from: Company, to: Company, kind: "facility" | "business" | "yard", refId: number, askFd: number): AssetSale => {
  act(x.w, from, { type: "list_asset_sale", kind, refId, askFd });
  const s = x.w.assetSales.at(-1)!;
  act(x.w, to, { type: "buy_asset_sale", saleId: s.id });
  return s;
};
/** Today's price of a business of a kind, moved with the catalogue as a yard's is. */
const priceNew = (w: World, kind: "shop" | "dealership"): number => (BASE.businesses.kinds[kind].priceFd * yardWorthFd(w, { yard: "small", trailerSpaces: 0 } as Company)) / BASE.token.catalogue.items.yardSmall.priceFd;
/**
 * What a sale at `askFd` takes of a buyer's `had` spend-only FD: `own`, its basis (the market's fee first, then, the sales tax
 * paid, the price), and `carried`, the price's part, which the seller has now.
 */
function spent(w: World, had: number, askFd: number): { own: number; carried: number } {
  const fee = askFd * feeShare;
  const carried = Math.min(askFd - fee, Math.max(0, had - fee - salesTaxOn(w, askFd)));
  return { own: Math.min(had, fee) + carried, carried };
}
const CHAINS: Chain[] = [
  {
    name: "a truck and its trailer",
    basis: (x) => x.rig.lockedBasisFd! + (x.trailer.launchBasis ? x.trailer.lockedBasisFd! : 0),
    worth: (x) => truckValue(x.w, x.rig),
    sell: (x, from, to, askFd) => listed(x, from, to, { type: "list_truck", truckId: x.rig.id, askFd, floorFd: askFd, stepFd: 0.01 }),
    list: (x, askFd) => upFor(x, { type: "list_truck", truckId: x.rig.id, askFd, floorFd: askFd, stepFd: 0.01 }),
  },
  {
    name: "a trailer alone",
    basis: (x) => x.spare.lockedBasisFd!,
    worth: (x) => trailerValue(x.w, x.spare),
    sell: (x, from, to, askFd) => listed(x, from, to, { type: "list_trailer", trailerId: x.spare.id, askFd, floorFd: askFd, stepFd: 0.01 }),
    list: (x, askFd) => upFor(x, { type: "list_trailer", trailerId: x.spare.id, askFd, floorFd: askFd, stepFd: 0.01 }),
  },
  {
    name: "a facility",
    basis: (x) => x.facility.lockedBasisFd!,
    worth: () => BASE.facilities.types.warehouse.priceFd,
    sell: (x, from, to, askFd) => sold(x, from, to, "facility", x.facility.id, askFd),
    list: (x, askFd) => upFor(x, { type: "list_asset_sale", kind: "facility", refId: x.facility.id, askFd }),
  },
  {
    name: "a business",
    basis: (x) => x.shop.lockedBasisFd!,
    worth: (x) => priceNew(x.w, "shop"),
    sell: (x, from, to, askFd) => sold(x, from, to, "business", x.shop.id, askFd),
    list: (x, askFd) => upFor(x, { type: "list_asset_sale", kind: "business", refId: x.shop.id, askFd }),
  },
  {
    name: "a dealership and its stock",
    basis: (x) => x.dealership.lockedBasisFd! + x.dealership.stockLockedFd!,
    worth: (x) => priceNew(x.w, "dealership") + stockWholesaleFd(x.w, x.dealership),
    sell: (x, from, to, askFd) => sold(x, from, to, "business", x.dealership.id, askFd),
    list: (x, askFd) => upFor(x, { type: "list_asset_sale", kind: "business", refId: x.dealership.id, askFd }),
  },
];

describe("betaLocks.assets: a basis follows its thing through a sale", () => {
  const share = 1 - feeShare;
  const take = (x: Cast, name: string, fd = 5_000_000, lockedFd = 0): Company => {
    const c = Object.assign(company(x.w, name), { yard: "small" as const });
    setCash(x.w, c, fd, lockedFd);
    return c;
  };

  for (const { name, basis, worth, sell, list } of CHAINS) {
    it(`${name}: sold under its worth it keeps what the price left of its basis, and sold on it brings its next owner spend-only FD for that`, () => {
      const x = launch(cast(ASSETS));
      const [b, v] = [basis(x), worth(x)];
      const [second, third] = [take(x, "Second"), take(x, "Third")];
      const low = v * 0.4;
      const first = brings(x.w, x.c, () => void sell(x, x.c, second, low));
      expect(first.fd).toBeCloseTo(low * share, 1);
      expect(first.spendOnly).toBeCloseTo(low * share, 1);
      const left = Math.min(b, v * share) - low * share;
      expect(left).toBeGreaterThan(0);
      expect(basis(x)).toBeCloseTo(left, 1);
      const next = brings(x.w, second, () => void sell(x, second, third, v));
      expect(next.fd).toBeCloseTo(v * share, 1);
      expect(next.spendOnly).toBeCloseTo(left, 1);
      expect(first.spendOnly + next.spendOnly + basis(x)).toBeLessThanOrEqual(b + 0.05);
      expect(basis(x)).toBeCloseTo(0, 1);
      // What the page can say before the sale is what the sale did.
      const y = launch(cast(ASSETS));
      expect(saleLeavesFd(y.w, list(y, low))).toBeCloseTo(left, 1);
    });

    it(`${name}: over a chain of sales, what became spend-only and what it still has come to no more than its basis and the spend-only FD its buyers paid with`, () => {
      for (const prices of [[0.1, 0.1, 0.1, 1], [0.5, 1.4, 0.3, 1], [1, 0.2, 1.2, 0.9], [0.8, 0.6, 0.4, 0.2]]) {
        const x = launch(cast(ASSETS));
        const [b, v] = [basis(x), worth(x)];
        let from = x.c;
        let put = 0; // the buyers' own spend-only FD
        let made = 0; // the sellers' FD that was free until the sale, or came to them free, and is spend-only since
        prices.forEach((times, i) => {
          const to = take(x, `Owner ${i}`, 5_000_000, 20_000 * (i % 2)); // every other one pays partly with spend-only FD
          const { own, carried } = spent(x.w, locked(x.w, to), v * times);
          made += brings(x.w, from, () => void sell(x, from, to, v * times)).spendOnly - carried;
          put += own;
          from = to;
        });
        expect(made + basis(x)).toBeLessThanOrEqual(b + put + 0.05);
        expect(made + basis(x)).toBeGreaterThanOrEqual(Math.min(b, v * share) - 0.05); // and none of what a sale at its worth returns is lost on the way
        expect(x.w.ledger.lockedSupply()).toBeLessThanOrEqual(x.w.ledger.supply());
      }
    });

    it(`${name}: at its worth, over it, or in a world that launched without the switch, a sale leaves nothing`, () => {
      for (const [levers, times] of [[ASSETS, 1], [ASSETS, 1.3], [PAPER, 0.4], [{}, 0.4]] as const) {
        const x = launch(cast(levers));
        const to = take(x, "Next", 5_000_000, 10_000);
        const stockFd = levers === ASSETS ? 0 : 40_000;
        if (levers !== ASSETS) {
          // As of things bought with spend-only FD: there a sale ends their basis, but for a dealership's stock's, which stays with the stock.
          for (const thing of [x.rig, x.spare, x.facility, x.shop, x.dealership]) thing.lockedBasisFd = 90_000;
          x.dealership.stockLockedFd = stockFd;
        }
        const askFd = worth(x) * times;
        const { own } = spent(x.w, 10_000, askFd);
        const got = brings(x.w, x.c, () => void sell(x, x.c, to, askFd));
        if (levers !== ASSETS) expect(got.spendOnly).toBeCloseTo(Math.min(90_000, askFd * share), 1);
        expect(basis(x) - (name.startsWith("a dealership") ? stockFd : 0)).toBeCloseTo(own, 1);
      }
    });
  }

  it("a yard sold under its worth keeps the rest of its basis for its next owner", () => {
    const w = world(ASSETS);
    const c = Object.assign(company(w, "First"), { yard: "small" as const });
    midnight(w);
    const b = c.yardLockedBasisFd!;
    const x = { w } as Cast;
    const [second, third] = [company(w, "Second"), company(w, "Third")];
    for (const o of [second, third]) setCash(w, o, 500_000);
    expect(brings(w, c, () => void sold(x, c, second, "yard", c.id, 10_000)).spendOnly).toBeCloseTo(9_500, 2);
    expect(second.yardLockedBasisFd).toBeCloseTo(b * share - 9_500, 2);
    expect(brings(w, second, () => void sold(x, second, third, "yard", second.id, b)).spendOnly).toBeCloseTo(b * share - 9_500, 2);
    expect([third.yard, third.yardLockedBasisFd]).toEqual(["small", 0]);
  });

  it("a rig traded in at a person's dealership keeps the part of its basis the offer left, and its sale from the lot brings that back", () => {
    const x = launch(cast(ASSETS));
    const other = buyer(x.w);
    const lot = buyBusiness(x.w, other, "dealership", "HOU");
    const v = truckValue(x.w, x.rig);
    const got = brings(x.w, x.c, () => act(x.w, x.c, { type: "trade_in", truckId: x.rig.id, dealershipId: lot.id }));
    expect(got.spendOnly).toBe(got.fd);
    expect(got.fd).toBeLessThan(v * share);
    const left = x.rig.lockedBasisFd! + x.trailer.lockedBasisFd!;
    expect(left).toBeCloseTo(v * share - got.fd, 1);
    // Tractor and trailer each keep their part, by what each would have brought back.
    expect(x.trailer.lockedBasisFd! / left).toBeCloseTo(trailerValue(x.w, x.trailer) / v, 6);
    const l = openListings(x.w).find((y) => y.truckId === x.rig.id)!;
    expect(brings(x.w, other, () => act(x.w, buyer(x.w), { type: "buy_listing", listingId: l.id })).spendOnly).toBeCloseTo(left, 1);
  });

  it("a rig sold under its worth: what the sale leaves is shared by what the tractor and the trailer would each have brought back alone", () => {
    const x = launch(cast(ASSETS));
    const trailerFd = trailerValue(x.w, x.trailer);
    const tractorFd = truckValue(x.w, x.rig) - trailerFd;
    // The tractor's basis is over its worth, the trailer's well under its own.
    [x.rig.lockedBasisFd, x.trailer.lockedBasisFd] = [tractorFd * 1.5, trailerFd * 0.4];
    const askFd = cents((tractorFd + trailerFd) * 0.3);
    const left = (tractorFd + trailerFd) * share - askFd * share; // the two bases come to more than the worth less the fee
    expect(tractorFd * 1.5 + trailerFd * 0.4).toBeGreaterThan((tractorFd + trailerFd) * share);
    const [tractorAlone, trailerAlone] = [tractorFd * share, trailerFd * 0.4];
    sellRig(x, x.rig, askFd);
    expect(x.rig.lockedBasisFd).toBeCloseTo((left * tractorAlone) / (tractorAlone + trailerAlone), 2);
    expect(x.trailer.lockedBasisFd).toBeCloseTo((left * trailerAlone) / (tractorAlone + trailerAlone), 2);
    expect(x.trailer.launchBasis).toBe(true);
  });

  it("a rig whose trailer has a basis of its own hands on the tractor's alone", () => {
    const x = launch(cast(ASSETS));
    delete x.trailer.launchBasis; // as of a trailer bought new since, with spend-only FD
    const [tractor, trailer] = [x.rig.lockedBasisFd!, x.trailer.lockedBasisFd!];
    const low = tractor * 0.4;
    sellRig(x, x.rig, low);
    expect(x.rig.lockedBasisFd).toBeCloseTo(tractor - low * share, 1);
    expect([x.trailer.lockedBasisFd, x.trailer.launchBasis]).toEqual([trailer, undefined]);
  });

  it("a unit of a dealership's stock sold under its worth, where a dealership may, brings its buyer's order what the price left", () => {
    const x = launch(cast({ ...ASSETS, "usedMarket.feePct": 0.01, "businesses.kinds.dealership.wholesaleShare": 1 }));
    act(x.w, x.c, { type: "set_shop_markup", businessId: x.dealership.id, markup: 0.95 });
    const worth = listPrice(x.w, "rig", "workhorse", "van");
    const before = x.dealership.stockLockedFd!;
    const got = buyUnit(x, {});
    expect(got).toEqual({ fd: cents(worth * 0.95), spendOnly: cents(worth * 0.95) });
    const order = x.w.orders.at(-1)!;
    expect(order.lockedPaidFd).toBeCloseTo(worth * 0.04, 2);
    expect(order.launchBasis).toBe(true);
    expect(before - x.dealership.stockLockedFd!).toBeCloseTo(worth * 0.99, 2); // the hundredth the market's fee is stays with the stock
    x.w.t = order.dueDay * DAY;
    deliverOrders(x.w);
    const truck = x.w.trucks.at(-1)!;
    const next = x.w.companies[truck.companyId - 1]!;
    expect(truck.lockedBasisFd! + hookedTrailer(x.w, truck)!.lockedBasisFd!).toBeCloseTo(worth * 0.04, 2);
    expect(brings(x.w, next, () => sellRig({ ...x, c: next }, truck, worth)).spendOnly).toBeCloseTo(worth * 0.04, 1);
  });

  it("what a sale left, an order's part of it included, is in the saved world", () => {
    const x = launch(cast(ALL));
    setCash(x.w, x.c, 200_000);
    act(x.w, x.c, { ...RIG, dealershipId: x.dealership.id });
    sellRig(x, x.rig, truckValue(x.w, x.rig) * 0.4);
    const text = encodeWorld(x.w);
    const { w } = decodeWorld(text, { cfg: applyLevers(BASE, ALL), net, feeds: neutralFeeds });
    expect(encodeWorld(w) === text).toBe(true);
    expect(w.orders.at(-1)!.launchBasis).toBe(true);
    expect(w.trailers[x.trailer.id - 1]!.launchBasis).toBe(true);
    expect(truckById(w, x.rig.id).lockedBasisFd).toBe(x.rig.lockedBasisFd);
  });
});

describe("betaLocks.deposits: a direct contract's performance stake", () => {
  /** Direct contracts go to a company with a sales rep on staff. */
  const signRep = (w: World, c: Company): void => {
    const rep = poolOf(w, "salesRep")[0]!;
    expect(offerStaff(w, c, rep, askingPay(w, rep) * 1.2, 0)).toBeNull();
  };
  /** A direct contract signed before the launch, its stake posted. */
  function signed(levers: Record<string, unknown>) {
    const w = world(levers);
    const c = company(w, "Contractor");
    setCash(w, c, 300_000);
    signRep(w, c);
    const lane = w.net.lanesFrom[c.homeHub]![0]!;
    const k: Contract = {
      id: w.nextContractId++, carrierId: c.id, origin: c.homeHub, dest: lane.dest, laneId: lane.id, equipment: "van", originPlace: PLACE_OF_HUB[c.homeHub]!, destPlace: PLACE_OF_HUB[lane.dest]!,
      ratePerMile: 3, loadsPerWeek: 2, startDay: 0, endDay: 0, offerExpiresDay: LAUNCH, tendered: 0, accepted: 0, acceptance: 0, cut: false, status: "offered", stakeFd: 0,
    };
    w.contracts.push(k);
    act(w, c, { type: "accept_contract", contractId: k.id });
    k.endDay = LAUNCH;
    return { w, c, k, lane, stake: w.ledger.balance(contractStakeAccount(k.id)) };
  }

  it("stays with its contract through the launch and comes back spend-only when it ends, less what refused tenders took", () => {
    for (const [levers, share] of [[DEPOSITS, 1], [ALL, 1], [PAPER, 0], [{}, 0]] as const) {
      const x = signed(levers);
      expect(x.stake).toBeGreaterThan(1_000);
      midnight(x.w);
      const acct = contractStakeAccount(x.k.id);
      expect([x.w.ledger.balance(acct), x.w.ledger.locked(acct), x.k.status]).toEqual([x.stake, x.stake * share, "active"]);
      expect(x.w.token.launch!.betaLocks?.depositsFd).toBe(share ? cents(x.stake) : undefined);
      const load: Load = { ...testLoad(x.w, x.lane), contractId: x.k.id, tenderedTo: x.c.id, bookNow: 3.2 };
      rejectTender(x.w, load);
      const took = (0.2 + BASE.contracts.direct.failFee * 3) * x.lane.miles;
      expect(x.w.ledger.balance(acct)).toBeCloseTo(x.stake - took, 1);
      const got = brings(x.w, x.c, () => weeklyContracts(x.w));
      expect(x.k.status).toBe("ended");
      expect(got.fd).toBeCloseTo(x.stake - took, 1);
      expect(got.spendOnly).toBe(got.fd * share);
    }
  });

  it("one signed after the launch comes back as it was paid", () => {
    const x = signed({});
    const w = midnight(world(DEPOSITS));
    const c = company(w, "Contractor");
    signRep(w, c);
    setCash(w, c, 300_000, 1_000);
    const k = { ...x.k, carrierId: c.id, status: "offered" as const, stakeFd: 0 };
    w.contracts.push(k);
    act(w, c, { type: "accept_contract", contractId: k.id });
    k.endDay = LAUNCH;
    expect(brings(w, c, () => weeklyContracts(w)).spendOnly).toBe(1_000);
  });
});

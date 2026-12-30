import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { botState, populate, restoreBotState, ruleBotHook, type BotState } from "@lanes/agents";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import {
  addTruck, applyAction, collateralOf, companyAccount, createWorld, decodeWorld, encodeWorld, financedCashNeed, formCompany, hookedTrailer, lentOnFd, listPrice, loanStakeAccount, lotPrice, NEW_TRUCK, npcDealerMult,
  openListings, ordersOf, purchaseTerms, salesTaxOn, stepHour, stockParts, truckById, truckValue, unhook, type Business, type Company, type Listing, type Truck, type World,
} from "../src/index.js";
import { gameRunWorld } from "./game-run-world.js";

/**
 * What a financed purchase's loan is written on (equipmentFinance.purchase.loanOnValue, valueSlack) and what is spend-only
 * in its buyer's cash after it (equipmentFinance.purchase.loanKeepsLock); purchaseLoans.ts lentOnFd, keepLoanLocked. Each purchase on
 * a set-up world, on the live levers, and both switches in a world played hour by hour.
 */
const BASE = applyLevers(gameRunWorld(), { "breakdowns.per1000MiNew": 0, "unlockLadder.enabled": false, "unlockLadder.beta.enabled": false });
const net = buildNetwork(hubs, BASE);
const VALUE = { "equipmentFinance.purchase.loanOnValue": true };
const LOCK = { "equipmentFinance.purchase.loanKeepsLock": true };
const SLACK = 0.02;
const STAKE = BASE.equipmentFinance.purchase.stakeShare;
/** The new-equipment tax owed on every new truck, the first one too. */
const TAXED = { "costs.newEquipmentTax.firstNewFree": false, "costs.newEquipmentTax.scrapCredit.enabled": false };

const world = (levers: Record<string, unknown> = {}, seed = 7): World => createWorld({ cfg: applyLevers(BASE, levers), net, feeds: neutralFeeds, seed, keepLedgerEntries: true });
function company(w: World, name: string, freePath = false): Company {
  return formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath, human: true });
}
const cash = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));
const locked = (w: World, c: Company): number => w.ledger.locked(companyAccount(c.id));
const free = (w: World, c: Company): number => w.ledger.free(companyAccount(c.id));
/** Sets a company's cash to `fd`, `lockedFd` of it spend-only. */
function setCash(w: World, c: Company, fd: number, lockedFd = 0): void {
  const d = Math.round((fd - cash(w, c)) * 100) / 100;
  if (d > 0) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), d, "test");
  else if (d < 0) w.ledger.post(w.t, companyAccount(c.id), "sink:fines", -d, "test");
  w.ledger.unlock(companyAccount(c.id), locked(w, c));
  w.ledger.lock(companyAccount(c.id), lockedFd);
}
const cents = (fd: number): number => Math.round(fd * 100) / 100;
const upToCent = (fd: number): number => Math.ceil(fd * 100 - 1e-6) / 100;
const text = (w: World): string => encodeWorld(w, botState(w));
/** What the ledger's entries since `from` put into `to`. */
const posted = (w: World, from: number, to: string): number => w.ledger.entries.slice(from).filter((e) => e.to === to).reduce((s, e) => s + e.amount, 0);

/** A worn truck on the used market at `times` its value, with its own trailer or as a tractor alone. */
function listed(w: World, times: number, tractorAlone = false, seller = company(w, "Seller")): { l: Listing; truck: Truck; worth: number; seller: Company } {
  const truck = addTruck(w, seller, "owned", "workhorse", "van");
  Object.assign(truck, { odometer: 210_000, milesSinceRebuild: 60_000, builtDay: -300 });
  if (tractorAlone) unhook(w, truck);
  const worth = truckValue(w, truck);
  const askFd = worth * times;
  expect(applyAction(w, seller.id, { type: "list_truck", truckId: truck.id, askFd, floorFd: askFd * 0.5, stepFd: 1 })).toEqual({ ok: true });
  return { l: openListings(w).at(-1)!, truck, worth, seller };
}
/** A person's dealership in Dallas at `markup` times list, with stock. */
function dealership(w: World, markup: number): Business {
  const owner = company(w, "Dealer");
  setCash(w, owner, 3_000_000);
  expect(applyAction(w, owner.id, { type: "buy_business", kind: "dealership", hubId: "DAL" })).toEqual({ ok: true });
  const b = w.businesses.find((x) => x.kind === "dealership" && x.ownerId === owner.id)!;
  expect(applyAction(w, owner.id, { type: "set_shop_markup", businessId: b.id, markup })).toEqual({ ok: true });
  expect(b.markup).toBe(markup);
  b.stock.tractor.workhorse = 3;
  b.stock.trailer.van = 3;
  return b;
}
const RIG = { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false } as const;

describe("the switches", () => {
  it("are off in the base config and in the live levers", () => {
    for (const cfg of [economyConfig, withLiveLevers()] as EconomyConfig[]) {
      const k = cfg.equipmentFinance.purchase;
      expect([k.loanOnValue, k.valueSlack, k.loanKeepsLock]).toEqual([false, SLACK, false]);
    }
  });

  it("a config without the keys buys on a loan as one with the switches off does", () => {
    const { loanOnValue: _a, valueSlack: _b, loanKeepsLock: _c, ...purchase } = BASE.equipmentFinance.purchase;
    const absent = { ...BASE, equipmentFinance: { ...BASE.equipmentFinance, purchase } } as unknown as EconomyConfig;
    const ends = [BASE, absent].map((cfg) => {
      const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 7, keepLedgerEntries: true });
      const { l, truck } = listed(w, 1.1);
      const b = dealership(w, 1.2);
      const c = company(w, "Buyer");
      setCash(w, c, 400_000, 100_000);
      const down = purchaseTerms(w, c, collateralOf(w, truck)).downShare;
      expect(applyAction(w, c.id, { type: "buy_listing", listingId: l.id, finance: true })).toEqual({ ok: true });
      expect(w.purchaseLoans[0]!.originalFd).toBe(l.askFd * (1 - down));
      // A newcomer's credit may allow one loan; a second company buys from the dealership.
      const d = company(w, "Second");
      setCash(w, d, 400_000);
      expect(applyAction(w, d.id, { ...RIG, dealershipId: b.id, finance: true })).toEqual({ ok: true });
      expect(w.purchaseLoans[1]!.originalFd).toBe(listPrice(w, "rig", "workhorse", "van") * 1.2 * (1 - purchaseTerms(w, d, NEW_TRUCK).downShare)); // its first new truck owes no new-equipment tax
      w.ledger.assertBalanced();
      return text(w);
    });
    expect(ends[1] === ends[0]).toBe(true);
  });
});

describe("equipmentFinance.purchase.loanOnValue: a listed truck", () => {
  it.each([
    ["under the value", 0.8, 0.8],
    ["at the value", 1, 1],
    ["at the value and the slack", 1 + SLACK, 1 + SLACK],
    ["over the value", 1.3, 1 + SLACK],
  ])("priced %s: the loan is written on the lower of the two, the buyer brings the rest in cash, and the sales tax is on the full price", (_name, times, lentTimes) => {
    for (const tractorAlone of [false, true]) {
      const w = world(VALUE);
      const { l, truck, worth, seller } = listed(w, times, tractorAlone);
      const own = hookedTrailer(w, truck);
      expect(own === null).toBe(tractorAlone); // both go, or the tractor alone
      const c = company(w, "Buyer");
      setCash(w, c, 300_000);
      const terms = purchaseTerms(w, c, collateralOf(w, truck));
      const lent = worth * lentTimes;
      expect(lentOnFd(w, l.askFd, worth)).toBeCloseTo(lent, 6);
      const need = financedCashNeed(w, c, l.askFd, collateralOf(w, truck), undefined, worth);
      const from = w.ledger.entries.length;
      const sellerHad = cash(w, seller);
      expect(applyAction(w, c.id, { type: "buy_listing", listingId: l.id, finance: true })).toEqual({ ok: true });
      const loan = w.purchaseLoans[0]!;
      expect(loan.originalFd).toBeCloseTo(lent * (1 - terms.downShare), 6);
      expect(loan.principalFd).toBe(loan.originalFd);
      expect(loan.termWeeks).toBe(terms.termWeeks);
      expect(loan.weeklyRate).toBe(terms.weeklyRate);
      expect(loan.truckId).toBe(truck.id);
      expect(posted(w, from, loanStakeAccount(loan.id))).toBeCloseTo(loan.originalFd * STAKE, 2);
      expect(posted(w, from, "sink:sales_tax")).toBeCloseTo(salesTaxOn(w, l.askFd), 2);
      // The cash: the price less the loan, the stake and the tax, which is what financedCashNeed said.
      expect(300_000 - cash(w, c)).toBeCloseTo(l.askFd - loan.originalFd + loan.originalFd * STAKE + salesTaxOn(w, l.askFd), 1);
      expect(Math.abs(300_000 - cash(w, c) - need)).toBeLessThan(0.02);
      // The seller is paid the whole price less its fees, as by a buyer with cash.
      const w2 = world(VALUE);
      const same = listed(w2, times, tractorAlone);
      const paysCash = company(w2, "Cash");
      setCash(w2, paysCash, 300_000);
      const had2 = cash(w2, same.seller);
      expect(applyAction(w2, paysCash.id, { type: "buy_listing", listingId: same.l.id })).toEqual({ ok: true });
      expect(cash(w, seller) - sellerHad).toBeCloseTo(cash(w2, same.seller) - had2, 6);
      expect(truck.companyId).toBe(c.id);
      if (own) expect(own.companyId).toBe(c.id);
      w.ledger.assertBalanced();
    }
  });

  it("a tractor alone is worth less than with its trailer, and its loan at the same price is written on less", () => {
    const loans = [false, true].map((alone) => {
      const w = world(VALUE);
      const { l } = listed(w, 1, alone);
      l.askFd = 150_000;
      const c = company(w, "Buyer");
      setCash(w, c, 300_000);
      expect(applyAction(w, c.id, { type: "buy_listing", listingId: l.id, finance: true })).toEqual({ ok: true });
      return w.purchaseLoans[0]!.originalFd;
    });
    expect(loans[1]!).toBeLessThan(loans[0]! * 0.9);
  });

  it("reads valueSlack from the config, and none in one without it", () => {
    const w = world({ ...VALUE, "equipmentFinance.purchase.valueSlack": 0.1 });
    expect(lentOnFd(w, 200_000, 100_000)).toBeCloseTo(110_000, 6);
    const { valueSlack: _s, ...purchase } = w.cfg.equipmentFinance.purchase;
    const bare = createWorld({ cfg: { ...w.cfg, equipmentFinance: { ...w.cfg.equipmentFinance, purchase } } as unknown as EconomyConfig, net, feeds: neutralFeeds, seed: 7 });
    expect(lentOnFd(bare, 200_000, 100_000)).toBe(100_000);
    expect(lentOnFd(bare, 90_000, 100_000)).toBe(90_000);
    expect(lentOnFd(bare, 200_000)).toBe(200_000); // no value given: the price
  });

  it("a buyer a cent short is told the cash the purchase needs and nothing moves; with that cash it goes through", () => {
    for (const times of [0.9, 1, 1.07, 1.3, 1.777]) {
      const w = world(VALUE);
      const { l, truck, worth } = listed(w, times);
      const c = company(w, "Buyer");
      const need = financedCashNeed(w, c, l.askFd, collateralOf(w, truck), undefined, worth);
      setCash(w, c, upToCent(need) - 0.01);
      const before = text(w);
      const reason = times > 1 + SLACK
        ? `you need ${Math.ceil(need).toLocaleString("en-US")} FD in cash for this purchase: the loan is written on the truck's value, not its price`
        : "not enough FD for the down payment and the loan's stake";
      expect(applyAction(w, c.id, { type: "buy_listing", listingId: l.id, finance: true })).toEqual({ ok: false, reason });
      expect(text(w) === before).toBe(true);
      expect(w.purchaseLoans).toHaveLength(0);
      setCash(w, c, upToCent(need) + 0.01);
      expect(applyAction(w, c.id, { type: "buy_listing", listingId: l.id, finance: true })).toEqual({ ok: true });
      expect(cash(w, c)).toBeLessThan(0.04);
      w.ledger.assertBalanced();
    }
  });

  it("a starter's lease deposit counts toward the cash, and stays with the lessor when the purchase is refused, to the cent", () => {
    const DEPOSIT = 5_000;
    let refused = 0;
    // Trucks a few miles apart, each with the cash it needs rounded to the cent on either side.
    for (let i = 0; i < 40; i++) {
      const w = world(VALUE);
      const { l, truck } = listed(w, 1.2);
      truck.odometer += i * 37;
      const worth = truckValue(w, truck);
      const c = company(w, "Starter", true);
      const npc = w.trucksByCompany.get(c.id)![0]!;
      npc.depositFd = DEPOSIT;
      const need = financedCashNeed(w, c, l.askFd, collateralOf(w, truck), undefined, worth);
      setCash(w, c, upToCent(need) - DEPOSIT - 0.01 * (i % 2));
      const before = text(w);
      const r = applyAction(w, c.id, { type: "buy_listing", listingId: l.id, finance: true });
      if (r.ok) {
        expect(npc.status).toBe("retired");
        expect(npc.depositFd).toBe(0);
        expect(cash(w, c)).toBeLessThan(0.03);
      } else {
        refused++;
        expect("reason" in r ? r.reason : "").toMatch(/^you need [\d,]+ FD in cash for this purchase/);
        expect(text(w) === before).toBe(true);
        expect(npc.depositFd).toBe(DEPOSIT);
      }
      w.ledger.assertBalanced();
    }
    expect(refused).toBeGreaterThanOrEqual(20);
    expect(refused).toBeLessThan(40);
  });
});

describe("equipmentFinance.purchase.loanOnValue: a new unit", () => {
  it.each([
    ["under list", 0.95, 0.95],
    ["at list", 1, 1],
    ["over list", 1.2, 1 + SLACK],
  ])("from a person's dealership %s: the loan is written on the lower of its price and the game dealer's list price, with that part's new-equipment tax", (_name, markup, lentTimes) => {
    for (const tractorOnly of [false, true]) {
      const w = world({ ...VALUE, ...TAXED, "businesses.kinds.dealership.markupRange": [0.9, 1.2] });
      const b = dealership(w, markup);
      const kind = tractorOnly ? "tractor" : "rig";
      const list = listPrice(w, kind, "workhorse", "van");
      const price = list * markup;
      const pct = w.cfg.costs.newEquipmentTax.pct;
      const c = company(w, "Buyer");
      setCash(w, c, 300_000);
      const terms = purchaseTerms(w, c, NEW_TRUCK);
      const need = financedCashNeed(w, c, price, NEW_TRUCK, stockParts(w, b, c.id, kind, "workhorse", "van"), list);
      const from = w.ledger.entries.length;
      expect(applyAction(w, c.id, { ...RIG, tractorOnly, dealershipId: b.id, finance: true })).toEqual({ ok: true });
      const loan = w.purchaseLoans[0]!;
      expect(loan.originalFd).toBeCloseTo(list * lentTimes * (1 + pct) * (1 - terms.downShare), 5);
      expect(loan.orderId).toBe(ordersOf(w, c.id)[0]!.id);
      // The seller and both taxes are paid on the full price.
      expect(posted(w, from, companyAccount(b.ownerId))).toBeCloseTo(price, 2);
      expect(posted(w, from, "sink:sales_tax")).toBeCloseTo(salesTaxOn(w, price), 2);
      expect(posted(w, from, "sink:new_equipment_tax")).toBeCloseTo(price * pct, 2);
      expect(300_000 - cash(w, c)).toBeCloseTo(price * (1 + pct) + salesTaxOn(w, price) - loan.originalFd * (1 - STAKE), 1);
      expect(Math.abs(300_000 - cash(w, c) - need)).toBeLessThan(0.02);
      w.ledger.assertBalanced();
      // A buyer short of that cash is refused before anything moves.
      const d = company(w, "Short");
      const needs = financedCashNeed(w, d, price, NEW_TRUCK, stockParts(w, b, d.id, kind, "workhorse", "van"), list);
      setCash(w, d, upToCent(needs) - 0.01);
      const before = text(w);
      const r = applyAction(w, d.id, { ...RIG, tractorOnly, dealershipId: b.id, finance: true });
      expect(r).toEqual({ ok: false, reason: markup > 1 + SLACK ? `you need ${Math.ceil(needs).toLocaleString("en-US")} FD in cash for this purchase: the loan is written on the truck's value, not its price` : "not enough FD for the down payment and the loan's stake" });
      expect(text(w) === before).toBe(true);
    }
  });

  it("at the game's own dealer and used lot a loan is written on the price, the same with the switch on or off", () => {
    const ends = [{}, VALUE].map((levers) => {
      const w = world({ ...TAXED, ...levers });
      dealership(w, 1.2); // with a dealership open the game's dealer asks more than list
      expect(npcDealerMult(w)).toBeGreaterThan(1 + SLACK);
      const pct = w.cfg.costs.newEquipmentTax.pct;
      const price = listPrice(w, "rig", "workhorse", "van") * npcDealerMult(w);
      const [a, b] = [company(w, "New"), company(w, "Used")];
      setCash(w, a, 300_000);
      setCash(w, b, 300_000);
      expect(applyAction(w, a.id, { ...RIG, finance: true })).toEqual({ ok: true });
      expect(w.purchaseLoans[0]!.originalFd).toBeCloseTo(price * (1 + pct) * (1 - purchaseTerms(w, a, NEW_TRUCK).downShare), 5);
      w.usedLot.stock = 5;
      const lot = lotPrice(w, "workhorse", "van") * npcDealerMult(w);
      expect(applyAction(w, b.id, { ...RIG, used: true, finance: true })).toEqual({ ok: true });
      const loan = w.purchaseLoans[1]!;
      expect(loan.originalFd).toBeGreaterThan(lot * 0.5 - 0.01);
      expect(loan.originalFd).toBeLessThan(lot);
      w.ledger.assertBalanced();
      return text(w);
    });
    expect(ends[1] === ends[0]).toBe(true);
  });
});

describe("equipmentFinance.purchase.loanKeepsLock", () => {
  /** The four purchases a loan can pay for: each buys for `c` and returns the price. */
  const PATHS: [string, (w: World) => { price: number; buy: (c: Company) => unknown }][] = [
    ["a listed truck", (w) => {
      const { l } = listed(w, 1);
      return { price: l.askFd, buy: (c) => applyAction(w, c.id, { type: "buy_listing", listingId: l.id, finance: true }) };
    }],
    ["a new truck from a person's dealership", (w) => {
      const b = dealership(w, 1);
      return { price: listPrice(w, "rig", "workhorse", "van"), buy: (c) => applyAction(w, c.id, { ...RIG, dealershipId: b.id, finance: true }) };
    }],
    ["a new truck from the game's dealer", (w) => ({ price: listPrice(w, "rig", "workhorse", "van"), buy: (c) => applyAction(w, c.id, { ...RIG, finance: true }) })],
    ["a rig from the game's used lot", (w) => {
      w.usedLot.stock = 5;
      return { price: lotPrice(w, "workhorse", "van"), buy: (c) => applyAction(w, c.id, { ...RIG, used: true, finance: true }) };
    }],
  ];

  it.each(PATHS)("%s on a loan: the free FD the buyer already had stays free, and it ends with no more of it than before", (_name, setUp) => {
    for (const lockedFd of [400_000, 390_000, 150_000, 100_000, 20_000]) {
      const w = world(LOCK);
      const { price, buy } = setUp(w);
      const c = company(w, "Buyer");
      setCash(w, c, 400_000, lockedFd);
      const had = free(w, c);
      expect(buy(c)).toEqual({ ok: true });
      const loan = w.purchaseLoans[0]!;
      expect(loan.originalFd).toBeGreaterThan(price * 0.4);
      expect(free(w, c)).toBe(Math.min(had, cash(w, c)));
      expect(locked(w, c)).toBeCloseTo(cash(w, c) - free(w, c), 2);
      if (lockedFd >= 390_000) expect(free(w, c)).toBe(had); // spend-only FD paid all of the buyer's own part
      expect(w.ledger.locked(loanStakeAccount(loan.id))).toBeCloseTo(Math.min(loan.stakeFd, lockedFd), 2); // the stake is held spend-only and comes back so
      w.ledger.assertBalanced();
    }
  });

  it.each(PATHS)("%s on a loan the buyer pays its own part of with free FD as well: none of the free FD it has left is spend-only", (_name, setUp) => {
    // The cash for the purchase and 10,000 more, a tenth of it spend-only: the purchase takes that and some of the free FD.
    const probe = world(LOCK);
    const first = setUp(probe);
    const p = company(probe, "Probe");
    setCash(probe, p, 400_000);
    expect(first.buy(p)).toEqual({ ok: true });
    const need = 400_000 - cash(probe, p);
    const w = world(LOCK);
    const { buy } = setUp(w);
    const c = company(w, "Buyer");
    setCash(w, c, Math.ceil(need + 10_000), Math.floor(need / 10));
    expect(buy(c)).toEqual({ ok: true });
    expect(cash(w, c)).toBeGreaterThan(9_999);
    expect(locked(w, c)).toBe(0);
    w.ledger.assertBalanced();
  });

  it("a new rig on a loan with 80,000 FD in cash, 30,000 of it spend-only: what is left is the buyer's own free FD, and stays free", () => {
    const w = world({ ...LOCK, ...TAXED });
    const c = company(w, "Buyer");
    const parts = { tractorFd: 140_000, trailerFd: 42_000 };
    const need = financedCashNeed(w, c, 182_000, NEW_TRUCK, parts);
    setCash(w, c, 80_000, 30_000);
    expect(applyAction(w, c.id, { ...RIG, finance: true })).toEqual({ ok: true });
    expect(cash(w, c)).toBeCloseTo(80_000 - need, 1);
    expect(cash(w, c)).toBeGreaterThan(5_000);
    expect(locked(w, c)).toBe(0);
  });

  it.each(PATHS)("%s on a loan with free FD alone: the purchase is the same with the switch on or off, and none of the buyer's cash is spend-only", (_name, setUp) => {
    const ends = [LOCK, {}].map((levers) => {
      const w = world(levers);
      const { buy } = setUp(w);
      const c = company(w, "Buyer");
      setCash(w, c, 400_000);
      expect(buy(c)).toEqual({ ok: true });
      expect(locked(w, c)).toBe(0);
      const loan = w.purchaseLoans[0]!;
      expect(loan.lockedPaidFd).toBe(levers === LOCK ? 0 : undefined); // the loan's count begins with the switch on (purchaseLoans.ts countPrincipal)
      delete loan.lockedPaidFd;
      return text(w);
    });
    expect(ends[1] === ends[0]).toBe(true); // and nothing else in the world differs
  });

  it("changes no payment: the ledger's entries and what the seller holds are the same with the switch on or off, and the truck's spend-only basis is no more than the price less the loan", () => {
    for (const [, setUp] of PATHS) {
      const [on, off] = [LOCK, {}].map((levers) => {
        const w = world(levers);
        const { price, buy } = setUp(w);
        const c = company(w, "Buyer");
        setCash(w, c, 400_000, 200_000);
        expect(buy(c)).toEqual({ ok: true });
        const basis = ordersOf(w, c.id)[0]?.lockedPaidFd ?? truckById(w, w.purchaseLoans[0]!.truckId).lockedBasisFd!;
        return { basis, own: price - w.purchaseLoans[0]!.originalFd, paid: JSON.stringify([w.ledger.entries, w.companies.filter((x) => x.id !== c.id).map((x) => [cash(w, x), locked(w, x)])]) };
      }) as [{ basis: number; own: number; paid: string }, { basis: number; own: number; paid: string }];
      expect(on.paid === off.paid).toBe(true);
      expect(off.basis).toBeGreaterThan(off.own);
      expect(on.basis).toBeCloseTo(on.own, 6);
    }
  });

  /** The purchases that replace a leased truck and count its deposit toward the cash. */
  const REPLACES: [string, (w: World) => (c: Company) => unknown][] = [
    ["the game's dealer", (w) => (c) => applyAction(w, c.id, { ...RIG, replaceNpcLease: true, finance: true })],
    ["the used lot", (w) => {
      w.usedLot.stock = 5;
      return (c) => applyAction(w, c.id, { ...RIG, used: true, replaceNpcLease: true, finance: true });
    }],
    ["a listing", (w) => {
      const { l } = listed(w, 1);
      return (c) => applyAction(w, c.id, { type: "buy_listing", listingId: l.id, finance: true });
    }],
  ];

  it.each(REPLACES)("%s: a starter's lease deposit comes back as it was paid in, free or spend-only, and what comes back free stays free", (_name, setUp) => {
    for (const paidLockedFd of [0, 2_000, 5_000]) {
      const w = world(LOCK);
      const buy = setUp(w);
      const c = company(w, "Starter", true);
      const npc = w.trucksByCompany.get(c.id)![0]!;
      npc.depositFd = 5_000;
      npc.depositLockedFd = paidLockedFd;
      setCash(w, c, 200_000, 200_000);
      expect(buy(c)).toEqual({ ok: true });
      expect(npc.depositFd).toBe(0);
      expect(free(w, c)).toBe(5_000 - paidLockedFd);
      w.ledger.assertBalanced();
    }
  });

  it("a purchase a dealership can't fill leaves the buyer's cash as it was, free and spend-only, and opens no loan", () => {
    const w = world(LOCK);
    const b = dealership(w, 1);
    b.stock.tractor.workhorse = 0;
    const c = company(w, "Buyer");
    for (const lockedFd of [0, 30_000, 250_000, 400_000]) {
      setCash(w, c, 400_000, lockedFd);
      expect(applyAction(w, c.id, { ...RIG, dealershipId: b.id, finance: true })).toEqual({ ok: false, reason: "out of stock" });
      expect([cash(w, c), locked(w, c), free(w, c)]).toEqual([400_000, lockedFd, 400_000 - lockedFd]);
      expect(w.ledger.lockDebt(companyAccount(c.id))).toBe(0);
      expect(w.purchaseLoans).toEqual([]);
      w.ledger.assertBalanced();
    }
  });

  it("a starter's first truck frees what the free path earned, on a loan as for cash", () => {
    const w = world(LOCK);
    const { l } = listed(w, 1);
    const c = company(w, "Starter", true);
    setCash(w, c, 300_000, 300_000);
    c.freePathLockedFd = 300_000;
    expect(applyAction(w, c.id, { type: "buy_listing", listingId: l.id, finance: true })).toEqual({ ok: true });
    expect(c.freePathLockedFd).toBe(0);
    expect(locked(w, c)).toBe(0);
    w.ledger.assertBalanced();
  });
});

describe("played hour by hour with both switches on", () => {
  const cfg = applyLevers(gameRunWorld(), { ...VALUE, ...LOCK });
  const hours = (w: World, n: number): void => {
    for (let h = 0; h < n; h++) stepHour(w, ruleBotHook);
  };
  /** A world of the game's companies `warm` days in, with a person's seller and two buyers, whose cash is spend-only. */
  function start(warm: number): { w: World; ids: number[] } {
    const w = createWorld({ cfg, net: buildNetwork(hubs, cfg), feeds: neutralFeeds, seed: 20_261_229 });
    populate(w, { freeOwnerOperators: 40, fleets: 8, brokers: 6 });
    hours(w, warm * 24);
    const seller = company(w, "Seller");
    const buyers = [company(w, "First"), company(w, "Second")];
    for (const c of buyers) setCash(w, c, 250_000, 250_000);
    listed(w, 1.3, false, seller);
    listed(w, 1.3, true, seller);
    return { w, ids: buyers.map((c) => c.id) };
  }
  /** The `i`th buyer takes the seller's `i`th truck on a loan. */
  function buy(w: World, ids: number[], i: number): void {
    const seller = w.companies.find((c) => c.name === "Seller")!;
    const l = w.listings.filter((x) => x.sellerId === seller.id)[i]!;
    const truck = truckById(w, l.truckId);
    const lent = lentOnFd(w, l.askFd, truckValue(w, truck));
    expect(lent).toBeLessThan(l.askFd);
    const down = purchaseTerms(w, w.companies[ids[i]! - 1]!, collateralOf(w, truck)).downShare;
    expect(applyAction(w, ids[i]!, { type: "buy_listing", listingId: l.id, finance: true })).toEqual({ ok: true });
    const loan = w.purchaseLoans.at(-1)!;
    expect(loan.originalFd).toBeCloseTo(lent * (1 - down), 6);
    expect(w.ledger.free(companyAccount(ids[i]!))).toBe(0);
  }

  it("one seed played twice is equal each day, the ledger sums to zero, and a world saved between two purchases and restored plays on as the one never saved", () => {
    const [a, b] = [start(3), start(3)];
    let restored: World | null = null;
    for (let d = 0; d < 12; d++) {
      const all = [a.w, b.w, ...(restored ? [restored] : [])];
      if (d === 1) for (const w of all) buy(w, a.ids, 0);
      if (d === 5) for (const w of all) buy(w, a.ids, 1);
      for (const w of all) hours(w, 24);
      const day = text(a.w);
      expect(text(b.w) === day).toBe(true);
      if (restored) expect(text(restored) === day).toBe(true);
      a.w.ledger.assertBalanced();
      if (d === 3) {
        const r = decodeWorld(day, { cfg, net: a.w.net, feeds: a.w.feeds });
        restoreBotState(r.w, r.extras as BotState);
        restored = r.w;
      }
    }
    expect(restored).not.toBeNull();
    expect(a.w.purchaseLoans.filter((x) => a.ids.includes(x.borrowerId))).toHaveLength(2);
    expect(a.w.purchaseLoans.length).toBeGreaterThan(2); // the game's companies bought on loans too
  }, 240_000);
});

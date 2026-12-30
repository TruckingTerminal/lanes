import { describe, expect, it } from "vitest";
import { applyLevers } from "@lanes/config";
import { botState } from "@lanes/agents";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import {
  addTruck, applyAction, assetPriceUsd, cancelPurchaseLoan, collateralOf, companyAccount, creditCacheState, creditScore, createWorld, encodeWorld, financedCashNeed, financePurchase, formCompany, listPrice, loanStakeAccount,
  lotPrice, lotSpec, NEW_TRUCK, newEquipmentTaxFd, newPartsOf, npcDealerDays, npcDealerMult, openListings, ordersOf, purchaseTerms, quoteFor, salesTaxOn, stockParts, truckCap, trailerCap, truckValue, unhook,
  type Action, type Business, type Company, type Listing, type Truck, type World,
} from "../src/index.js";
import { gameRunWorld } from "./game-run-world.js";
import { LOAN_WAYS } from "./loan-switches.js";

/**
 * A truck purchase that is refused leaves the world's saved state exactly as it was before the order (actions.ts buy_asset
 * and buy_listing; market.ts listingBlock, dealerships.ts stockBlock, purchaseLoans.ts financeBlock): on each path, for each
 * refusal it can give, and over a table of orders from a fixed seed whose cash is near what the purchase costs. A purchase
 * that goes through is covered in full, its price, taxes and fees to the cent as the ledger posts them.
 */
const BASE = applyLevers(gameRunWorld(), { "breakdowns.per1000MiNew": 0, "unlockLadder.enabled": false, "unlockLadder.beta.enabled": false });
const net = buildNetwork(hubs, BASE);
/** The new-equipment tax owed on every new truck, the first one too. */
const TAXED = { "costs.newEquipmentTax.firstNewFree": false, "costs.newEquipmentTax.scrapCredit.enabled": false };
const DEPOSIT = 5_000.126; // not a whole number of cents

const world = (levers: Record<string, unknown> = {}, seed = 7): World => createWorld({ cfg: applyLevers(BASE, levers), net, feeds: neutralFeeds, seed });
const company = (w: World, name: string, freePath = false): Company => formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath, human: true });
const cash = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));
const locked = (w: World, c: Company): number => w.ledger.locked(companyAccount(c.id));
const free = (w: World, c: Company): number => w.ledger.free(companyAccount(c.id));
const cents = (fd: number): number => Math.round(fd * 100) / 100;
const text = (w: World): string => encodeWorld(w, botState(w));
const leased = (w: World, c: Company): Truck | undefined => w.trucksByCompany.get(c.id)!.find((t) => t.lease === "npc");

/** Sets a company's cash to `fd`, `lockedFd` of it spend-only. */
function setCash(w: World, c: Company, fd: number, lockedFd = 0): void {
  const d = cents(fd - cash(w, c));
  if (d > 0) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), d, "test");
  else if (d < 0) w.ledger.post(w.t, companyAccount(c.id), "sink:fines", -d, "test");
  w.ledger.unlock(companyAccount(c.id), locked(w, c));
  w.ledger.lock(companyAccount(c.id), lockedFd);
}
/** A starter on a lease, `depositFd` of its deposit paid in, a part of that with spend-only FD. */
function starter(w: World, name = "Starter", depositFd = DEPOSIT, depositLockedFd = 0): Company {
  const c = company(w, name, true);
  Object.assign(leased(w, c)!, { depositFd, depositDueFd: depositFd, depositLockedFd });
  return c;
}
function listed(w: World, askFd: number, spec: Partial<Truck> = {}, tractorAlone = false): Listing {
  const seller = company(w, "Seller");
  const truck = addTruck(w, seller, "owned", "workhorse", "van");
  Object.assign(truck, { odometer: 210_000, milesSinceRebuild: 60_000, builtDay: -300 }, spec);
  if (tractorAlone) unhook(w, truck);
  expect(applyAction(w, seller.id, { type: "list_truck", truckId: truck.id, askFd, floorFd: askFd * 0.5, stepFd: 1 })).toEqual({ ok: true });
  return openListings(w).at(-1)!;
}
function dealership(w: World, markup = 1): Business {
  const owner = company(w, "Dealer");
  setCash(w, owner, 3_000_000);
  expect(applyAction(w, owner.id, { type: "buy_business", kind: "dealership", hubId: "DAL" })).toEqual({ ok: true });
  const b = w.businesses.find((x) => x.kind === "dealership" && x.ownerId === owner.id)!;
  b.markup = markup;
  b.stock.tractor.workhorse = 3;
  b.stock.trailer.van = 3;
  return b;
}
const RIG = { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false } as const;
type Buy = Extract<Action, { type: "buy_asset" | "buy_listing" }>;

/** Three ways to pay: for cash, and on a loan with each of the loan switches' ways. */
const PAYS: [string, Record<string, unknown>, boolean][] = [["for cash", {}, false], ...LOAN_WAYS.map(([name, levers]): [string, Record<string, unknown>, boolean] => [`on a loan, ${name}`, levers, true])];

/** One refusal: the world it needs, who orders what, and what the order is told. */
type Case = { path: string; told: string | RegExp; loan?: boolean; levers?: Record<string, unknown>; set: (w: World, finance: boolean) => { c: Company; a: Buy } };
/** A buyer with a leased truck and its deposit, and cash of which a part is spend-only. */
function buyer(w: World, fd = 400_000, lockedFd = fd * 0.4): Company {
  const c = starter(w, "Buyer", DEPOSIT, 1_200);
  setCash(w, c, fd, lockedFd);
  return c;
}
/** How each path is ordered, set up in `w`: what a buyer of its own is refused for is the same on all of them. */
const ORDERS: [string, (w: World, finance: boolean) => Buy][] = [
  ["the game's dealer", (_w, finance) => ({ ...RIG, finance })],
  ["the game's dealer, early", (_w, finance) => ({ ...RIG, finance, expedite: true })],
  ["the used lot", (w, finance) => { w.usedLot.stock = 5; return { ...RIG, used: true, finance }; }],
  ["a person's dealership", (w, finance) => ({ ...RIG, dealershipId: dealership(w).id, finance })],
  ["a listing", (w, finance) => ({ type: "buy_listing", listingId: listed(w, 90_000).id, finance })],
];
const replaces = (a: Buy): Buy => (a.type === "buy_asset" ? { ...a, replaceNpcLease: true } : a);

const CASES: Case[] = [];
for (const [path, order] of ORDERS) {
  const early = path.endsWith("early");
  const on = (told: Case["told"], set: Case["set"], more: Partial<Case> = {}) => CASES.push({ path, told, set, ...more });
  on("only a carrier can run trucks", (w, f) => {
    const a = order(w, f);
    const c = formCompany(w, { name: "Desk", role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
    setCash(w, c, 400_000, 50_000);
    return { c, a };
  });
  on("no permanent purchases during the season close", (w, f) => {
    const s = { a: order(w, f), c: buyer(w) };
    w.t = (w.cfg.time.daysPerSeason - 1) * w.cfg.time.gameMinutesPerDay;
    return s;
  }, { levers: { "seasonClose.enabled": true } });
  on("your authority is revoked", (w, f) => {
    const s = { a: order(w, f), c: buyer(w) };
    s.c.authority.status = "revoked";
    return s;
  });
  on("the company is being liquidated", (w, f) => {
    const s = { a: order(w, f), c: buyer(w) };
    s.c.liquidatingSince = 0;
    return s;
  });
  on("a fee is due: pay it first", (w, f) => {
    const s = { a: order(w, f), c: buyer(w) };
    w.fees!.co[s.c.id]!.dueUsd = 5;
    return s;
  }, { levers: { "token.fees.enabled": true } });
  on(/^until you file your authority you can run \d+ trucks$/, (w, f) => {
    const c = company(w, "Unfiled");
    for (let i = 0; i < w.cfg.token.fees.includedTrucks; i++) addTruck(w, c, "owned", "workhorse", "van");
    setCash(w, c, 400_000, 50_000);
    return { c, a: order(w, f) };
  }, { levers: { "token.fees.enabled": true } });
  on("the company is at its truck limit", (w, f) => {
    const c = company(w, "Full");
    for (let n = truckCap(w, c, false); n > 0; n--) addTruck(w, c, "owned", "workhorse", "van");
    setCash(w, c, 400_000, 50_000);
    return { c, a: order(w, f) };
  }, { levers: { "token.fees.enabled": false } });
  on(path === "a listing" ? "no room in the yard for its trailer" : "no room in the yard for another trailer", (w, f) => {
    const c = company(w, "Yard");
    c.trailerSpaces = -w.cfg.assets.yard[c.yard].trailers / w.cfg.assets.yard.spacePerPurchase; // no room at all
    expect(trailerCap(w, c)).toBe(0);
    setCash(w, c, 400_000, 50_000);
    return { c, a: order(w, f) };
  });
  on(/not enough FD/, (w, f) => ({ a: replaces(order(w, f)), c: buyer(w, 3_000, 1_000) }));
  if (path !== "a listing") {
    on("a replacement truck is already on order", (w, f) => {
      const c = buyer(w, 900_000);
      expect(applyAction(w, c.id, { ...RIG, replaceNpcLease: true })).toEqual({ ok: true });
      return { c, a: replaces(order(w, f)) };
    });
  }
  // On a loan.
  on("purchase loans aren't available", (w) => ({ a: replaces(order(w, true)), c: buyer(w) }), { loan: true, levers: { "equipmentFinance.purchase.enabled": false } });
  on(/^your credit allows \d+ open loans at most$/, (w) => {
    const [a, c] = [replaces(order(w, true)), buyer(w)];
    for (let i = 0; i < 12; i++) {
      const loan = financePurchase(w, c, 100, NEW_TRUCK);
      if (typeof loan === "string") break;
    }
    return { c, a };
  }, { loan: true });
  if (early) {
    on("early delivery isn't offered", (w, f) => ({ a: replaces(order(w, f)), c: buyer(w) }), { levers: { "assets.expedite.enabled": false } });
    on("there's no early slot before its ready day", (w, f) => {
      const [a, c] = [replaces(order(w, f)), buyer(w)];
      w.expedite = { byWeek: Object.fromEntries(Array.from({ length: 60 }, (_, i) => [i, 99])) };
      return { c, a };
    });
  }
}
CASES.push(
  { path: "the game's dealer", told: "none of those are left", set: (w, finance) => {
    const c = buyer(w);
    w.supply.tractor.workhorse = 0;
    return { c, a: { ...RIG, finance, replaceNpcLease: true } };
  } },
  { path: "the used lot", told: "there's no used lot", levers: { "usedMarket.npcLot.enabled": false }, set: (w, finance) => ({ c: buyer(w), a: { ...RIG, used: true, finance, replaceNpcLease: true } }) },
  { path: "the used lot", told: "used-lot rigs come from stock: there's no early delivery", set: (w, finance) => ({ c: buyer(w), a: { ...RIG, used: true, finance, expedite: true, replaceNpcLease: true } }) },
  { path: "the used lot", told: "the used lot only sells whole rigs", set: (w, finance) => ({ c: buyer(w), a: { ...RIG, used: true, finance, tractorOnly: true, replaceNpcLease: true } }) },
  { path: "the used lot", told: "the used lot is empty this week", set: (w, finance) => {
    w.usedLot.stock = 0;
    return { c: buyer(w), a: { ...RIG, used: true, finance, replaceNpcLease: true } };
  } },
  { path: "a person's dealership", told: "no such dealership", set: (w, finance) => ({ c: buyer(w), a: { ...RIG, dealershipId: 99, finance, replaceNpcLease: true } }) },
  { path: "a business that sells no trucks", told: "no such dealership", set: (w, finance) => {
    const b = dealership(w);
    b.kind = "shop";
    return { c: buyer(w), a: { ...RIG, dealershipId: b.id, finance, replaceNpcLease: true } };
  } },
  { path: "a person's dealership", told: "dealership orders always take a week: there's no early delivery", set: (w, finance) => ({ c: buyer(w), a: { ...RIG, dealershipId: dealership(w).id, finance, expedite: true } }) },
  { path: "a person's dealership", told: "that dealership isn't selling now", levers: { "token.fees.enabled": true }, set: (w, finance) => {
    const b = dealership(w);
    w.fees!.co[b.ownerId]!.dueUsd = 5;
    return { c: buyer(w), a: { ...RIG, dealershipId: b.id, finance, replaceNpcLease: true } };
  } },
  { path: "a person's dealership", told: "out of stock", set: (w, finance) => {
    const b = dealership(w);
    b.stock.tractor.workhorse = 0;
    return { c: buyer(w), a: { ...RIG, dealershipId: b.id, finance, replaceNpcLease: true } };
  } },
  { path: "a dealership's own stock, to its owner", told: "nothing to finance", loan: true, set: (w) => {
    const b = dealership(w);
    return { c: w.companies[b.ownerId - 1]!, a: { ...RIG, dealershipId: b.id, finance: true } };
  } },
  { path: "a listing", told: /^no such (truck )?listing$/, set: (w, finance) => ({ c: buyer(w), a: { type: "buy_listing", listingId: 99, finance } }) },
  { path: "a listing sold already", told: /^no such (truck )?listing$/, set: (w, finance) => {
    const l = listed(w, 90_000);
    const first = company(w, "First");
    setCash(w, first, 300_000);
    expect(applyAction(w, first.id, { type: "buy_listing", listingId: l.id })).toEqual({ ok: true });
    return { c: buyer(w), a: { type: "buy_listing", listingId: l.id, finance } };
  } },
  { path: "a listing", told: "can't buy your own truck", set: (w, finance) => {
    const l = listed(w, 90_000);
    const c = w.companies[l.sellerId - 1]!;
    setCash(w, c, 400_000, 100_000);
    return { c, a: { type: "buy_listing", listingId: l.id, finance } };
  } },
  { path: "a listing", told: "your leased truck has to be idle first", set: (w, finance) => {
    const [l, c] = [listed(w, 90_000), buyer(w)];
    leased(w, c)!.status = "loaded";
    return { c, a: { type: "buy_listing", listingId: l.id, finance } };
  } },
  { path: "a listing", told: /^the lender won't finance a truck past [\d,]+ miles: cash only$/, loan: true, set: (w) => ({ a: { type: "buy_listing", listingId: listed(w, 20_000, { odometer: 5_000_000 }).id, finance: true }, c: buyer(w) }) },
  { path: "a listing", told: /^the lender won't finance a truck over \d+ years old: cash only$/, loan: true, set: (w) => ({ a: { type: "buy_listing", listingId: listed(w, 20_000, { builtDay: -20_000 }).id, finance: true }, c: buyer(w) }) },
);
const OWNER_SHORT: Case = { path: "a dealership's own stock, to its owner", told: "not enough FD", set: (w) => {
  const b = dealership(w);
  const c = w.companies[b.ownerId - 1]!;
  setCash(w, c, 100, 40); // the new-equipment tax on the wholesale price is still owed
  return { c, a: { ...RIG, dealershipId: b.id } };
} };
/** For dollars, at the game's dealer: the farming season's window. */
const USD = { "token.catalogue.usdWindow.enabled": true, "token.catalogue.usdWindow.assets.enabled": true };
const USD_CASES: Case[] = [
  { path: "for dollars", told: "you can't pay in dollars now", levers: { "token.catalogue.usdWindow.assets.enabled": false }, set: (w) => ({ c: buyer(w), a: { ...RIG, pay: "usd", replaceNpcLease: true } }) },
  { path: "for dollars", told: "not enough dollars", levers: USD, set: (w) => ({ c: buyer(w), a: { ...RIG, pay: "usd", replaceNpcLease: true } }) },
  { path: "for dollars", told: "that's over this season's dollar cap", levers: { ...USD, "token.catalogue.usdWindow.assets.capUsdPerMc": 10 }, set: (w) => {
    const c = buyer(w);
    c.usd.wallet = 1e6;
    return { c, a: { ...RIG, pay: "usd", replaceNpcLease: true } };
  } },
  { path: "for dollars, early", told: "not enough FD for the early delivery fee", levers: USD, set: (w) => {
    const c = buyer(w, 10, 5);
    c.usd.wallet = 1e6;
    return { c, a: { ...RIG, pay: "usd", expedite: true, replaceNpcLease: true } };
  } },
];

/** The refusal is the one told, and the saved state is what it was. */
function refused(w: World, c: Company, a: Action, told: string | RegExp): void {
  const before = text(w);
  const r = applyAction(w, c.id, a);
  expect(r).toEqual({ ok: false, reason: typeof told === "string" ? told : expect.stringMatching(told) });
  expect(text(w) === before).toBe(true);
}

describe("a refused truck purchase leaves the saved world as it was", () => {
  for (const [pay, ways, finance] of PAYS) {
    it.each(CASES.filter((x) => finance || !x.loan).map((x): [string, string, Case] => [x.path, String(x.told), x]))(`%s, ${pay}: %s`, (_path, _told, x) => {
      const w = world({ ...TAXED, ...ways, ...x.levers });
      const { c, a } = x.set(w, finance);
      refused(w, c, a, x.told);
      w.ledger.assertBalanced();
    });
  }
  it.each([OWNER_SHORT, ...USD_CASES].map((x): [string, string, Case] => [x.path, String(x.told), x]))("%s: %s", (_path, _told, x) => {
    const w = world({ ...TAXED, ...x.levers });
    const { c, a } = x.set(w, false);
    refused(w, c, a, x.told);
  });
});

describe("the cash for the truck and not for the early delivery", () => {
  it.each(PAYS)("%s: the lease deposit stays with the lessor and the cash as it was; with the fee's FD the truck is ordered early", (_name, ways, finance) => {
    const w = world({ ...TAXED, ...ways });
    const c = starter(w, "Buyer", 5_000, 2_000);
    const price = listPrice(w, "rig", "workhorse", "van");
    const parts = newPartsOf(w, "rig", "workhorse", "van", price);
    const need = finance ? financedCashNeed(w, c, price, NEW_TRUCK, parts) : price + salesTaxOn(w, price) + newEquipmentTaxFd(w, c, parts);
    const q = quoteFor(w, { kind: "rig", tier: "workhorse", trailer: "van", priceFd: price, dueDay: npcDealerDays(w) });
    if ("why" in q) throw new Error(q.why);
    expect(q.feeFd).toBeGreaterThan(1_000);
    const a = { ...RIG, finance, expedite: true, replaceNpcLease: true } as const;
    // From the cash that covers the truck with its deposit to a few cents under what covers the fee as well.
    for (const over of [1, q.feeFd / 2, q.feeFd - 0.05]) {
      setCash(w, c, cents(need - 5_000 + over), 20_000);
      refused(w, c, a, "not enough FD for the truck and its early delivery");
      expect(leased(w, c)!.depositFd).toBe(5_000);
    }
    setCash(w, c, cents(need - 5_000 + q.feeFd + 0.05), 20_000);
    expect(applyAction(w, c.id, a)).toEqual({ ok: true });
    expect(leased(w, c)!.depositFd).toBe(0);
    expect(ordersOf(w, c.id)[0]!.expediteFeesFd).toBe(q.feeFd);
    expect(cash(w, c)).toBeLessThan(0.2);
    w.ledger.assertBalanced();
  });
});

describe("cash at the line to the cent", () => {
  /** What each order takes in cash from `c`, near enough, and the order: number `i` of a row of prices. */
  const TAKES: [string, (w: World, i: number, finance: boolean) => (c: Company) => { need: number; a: Buy }][] = [
    ["a listing", (w, i, finance) => {
      const l = listed(w, 80_000 + i * 0.373_7, { odometer: 200_000 + i * 1_017 });
      const truck = w.trucks[l.truckId - 1]!;
      return (c) => ({ need: finance ? financedCashNeed(w, c, l.askFd, collateralOf(w, truck), undefined, truckValue(w, truck)) : l.askFd + salesTaxOn(w, l.askFd), a: { type: "buy_listing", listingId: l.id, finance } });
    }],
    ["the used lot", (w, _i, finance) => {
      w.usedLot.stock = 5;
      const price = lotPrice(w, "workhorse", "van") * npcDealerMult(w);
      return (c) => ({ need: finance ? financedCashNeed(w, c, price, collateralOf(w, lotSpec(w, "van"))) : price + salesTaxOn(w, price), a: { ...RIG, finance, used: true, replaceNpcLease: true } });
    }],
    ...([["the game's dealer", false], ["the game's dealer, early", true]] as const).map(([name, expedite]): (typeof TAKES)[number] => [name, (w, _i, finance) => {
      const price = listPrice(w, "rig", "workhorse", "van") * npcDealerMult(w);
      const parts = newPartsOf(w, "rig", "workhorse", "van", price);
      const q = quoteFor(w, { kind: "rig", tier: "workhorse", trailer: "van", priceFd: price, dueDay: npcDealerDays(w) });
      const feeFd = expedite && !("why" in q) ? q.feeFd : 0;
      return (c) => ({ need: feeFd + (finance ? financedCashNeed(w, c, price, NEW_TRUCK, parts) : price + salesTaxOn(w, price) + newEquipmentTaxFd(w, c, parts)), a: { ...RIG, finance, expedite, replaceNpcLease: true } });
    }]),
    ["a person's dealership", (w, i, finance) => {
      const b = dealership(w, 1 + i * 0.000_123);
      const list = listPrice(w, "rig", "workhorse", "van");
      return (c) => {
        const parts = stockParts(w, b, c.id, "rig", "workhorse", "van");
        const price = list * b.markup;
        return { need: finance ? financedCashNeed(w, c, price, NEW_TRUCK, parts, list) : price + salesTaxOn(w, price) + newEquipmentTaxFd(w, c, parts), a: { ...RIG, finance, dealershipId: b.id, replaceNpcLease: true } };
      };
    }],
  ];
  const ROWS = TAKES.flatMap(([path, take]) => PAYS.map(([pay, ways, finance]): [string, string, Record<string, unknown>, boolean, (typeof TAKES)[number][1]] => [path, pay, ways, finance, take]));
  it.each(ROWS)("%s, %s: a cent short is refused with nothing moved, and the cash that goes through is never left under zero, the lease deposit read as the ledger pays it back", (path, _pay, ways, finance, take) => {
    let [bought, short, noDeposit] = [0, 0, 0];
    for (let i = 0; i < 24; i++) {
      const w = world({ ...TAXED, ...ways });
      w.dealerIndex.tractor.workhorse = 1 + i * 0.000_012_3; // a price that moves by a hair from one world to the next
      const order = take(w, i, finance);
      // One buyer in four has no lease; the others' deposits have up to nine tenths of a cent. A dealership's order leaves the deposit with the lessor.
      const held = i % 4 === 0 ? 0 : 5_000 + 0.001 * (i % 10);
      const c = held > 0 ? starter(w, "Buyer", held) : company(w, "Buyer");
      if (held === 0) noDeposit++;
      setCash(w, c, 1_000);
      const { need, a } = order(c);
      const counted = path === "a person's dealership" ? 0 : held;
      // From two cents under what is needed, a cent more each time until the purchase goes through.
      const from = Math.floor((need - counted) * 100) / 100 - 0.02;
      let went = false;
      for (let k = 0; k < 8 && !went; k++) {
        setCash(w, c, cents(from + k / 100), 10_000);
        const before = text(w);
        went = applyAction(w, c.id, a).ok;
        if (went) bought++;
        else {
          short++;
          expect(text(w) === before).toBe(true);
          expect(leased(w, c)?.depositFd ?? 0).toBe(held);
        }
      }
      expect(went).toBe(true);
      // For cash the first cent that goes through is the last cent it takes; a loan's own terms may ask for a cent or two more.
      if (!finance) expect(cash(w, c)).toBe(0);
      expect(cash(w, c)).toBeGreaterThanOrEqual(0);
      expect(cash(w, c)).toBeLessThan(0.04);
      w.ledger.assertBalanced();
    }
    expect([bought, noDeposit]).toEqual([24, 6]);
    expect(short).toBeGreaterThanOrEqual(24);
  });

  it("the used lot for cash: the price and its sales tax, with the lease deposit that comes back counted", () => {
    const w = world(TAXED);
    w.usedLot.stock = 5;
    const price = lotPrice(w, "workhorse", "van") * npcDealerMult(w);
    const tax = salesTaxOn(w, price);
    expect(tax).toBeGreaterThan(1_000);
    const [plain, onLease] = [company(w, "Plain"), starter(w, "Starter", 1_000)];
    const a = { ...RIG, used: true, replaceNpcLease: true } as const;
    for (const [c, deposit] of [[plain, 0], [onLease, 1_000]] as const) {
      for (const over of [0, tax / 2, tax - 0.05]) {
        setCash(w, c, cents(price - deposit + over), 5_000);
        refused(w, c, a, "not enough FD");
      }
      setCash(w, c, cents(price - deposit + tax + 0.02), 5_000);
      expect(applyAction(w, c.id, a)).toEqual({ ok: true });
      expect(cash(w, c)).toBeGreaterThanOrEqual(0);
      expect(cash(w, c)).toBeLessThan(0.04);
    }
    expect(leased(w, onLease)!.depositFd).toBe(0);
    w.ledger.assertBalanced();
  });

  it("for dollars, early: the fee is paid in FD, to the cent", () => {
    const w = world({ ...TAXED, ...USD });
    const c = company(w, "Buyer");
    c.usd.wallet = 1e6;
    const q = quoteFor(w, { kind: "rig", tier: "workhorse", trailer: "van", priceFd: listPrice(w, "rig", "workhorse", "van"), dueDay: npcDealerDays(w) });
    if ("why" in q) throw new Error(q.why);
    const a = { ...RIG, pay: "usd", expedite: true } as const;
    setCash(w, c, cents(q.feeFd - 0.01));
    refused(w, c, a, "not enough FD for the early delivery fee");
    setCash(w, c, q.feeFd);
    expect(applyAction(w, c.id, a)).toEqual({ ok: true });
    expect([cash(w, c), ordersOf(w, c.id)[0]!.expediteFeesFd]).toEqual([0, q.feeFd]);
  });

  it("the game's dealer with no new-equipment tax: the price and its sales tax", () => {
    const w = world({ "costs.newEquipmentTax.enabled": false });
    const c = company(w, "Buyer");
    const price = listPrice(w, "rig", "workhorse", "van");
    const tax = salesTaxOn(w, price);
    for (const over of [0, tax / 2, tax - 0.05]) {
      setCash(w, c, cents(price + over), 5_000);
      refused(w, c, RIG, "not enough FD");
    }
    setCash(w, c, cents(price + tax));
    expect(applyAction(w, c.id, RIG)).toEqual({ ok: true });
    expect(cash(w, c)).toBe(0);
  });
});

describe("what an order reads", () => {
  it("a credit score read by an order that is refused isn't kept: the next one is worked out from the company's cash as it is then", () => {
    const w = world();
    const c = company(w, "Buyer");
    setCash(w, c, 10_000);
    // Invoices owed over what its cash covers, so that the score reads its cash.
    w.receivables.push({ ...({} as World["receivables"][number]), payer: c.id, amountFd: 100_000 });
    expect(applyAction(w, c.id, { ...RIG, finance: true }).ok).toBe(false);
    setCash(w, c, 500_000);
    expect(creditScore(w, c)).toBe(w.cfg.token.credit.base + w.cfg.token.credit.recordPoints * w.cfg.token.credit.newRecord);
  });
  it.each(ORDERS)("%s on a loan, refused in a round that holds another company's score: that score stays and the buyer's isn't added", (_path, order) => {
    const w = world(TAXED);
    const a = replaces(order(w, true));
    const [c, other] = [buyer(w, 3_000, 1_000), company(w, "Other")];
    const had = creditScore(w, other);
    expect([...creditCacheState(w)!.scores]).toEqual([[other.id, had]]);
    refused(w, c, a, /not enough FD/);
    expect([...creditCacheState(w)!.scores]).toEqual([[other.id, had]]);
    // The order did read the buyer's score: the terms it is refused on are worked out from it.
    purchaseTerms(w, c);
    expect(creditCacheState(w)!.scores.has(c.id)).toBe(true);
  });
  it("a score the round had already stays", () => {
    const w = world();
    const c = company(w, "Buyer");
    setCash(w, c, 1_000);
    const had = creditScore(w, c);
    refused(w, c, { ...RIG, finance: true }, /not enough FD/);
    expect(creditScore(w, c)).toBe(had);
  });
});

describe("a loan undone", () => {
  it.each(LOAN_WAYS)("%s: the buyer's cash is as it was before the loan landed, free and spend-only", (_name, levers) => {
    const w = world(levers);
    const c = company(w, "Buyer");
    for (const lockedFd of [0, 500, 30_000, 100_000, 250_000, 400_000]) {
      setCash(w, c, 400_000, lockedFd);
      const loan = financePurchase(w, c, 200_000, NEW_TRUCK);
      if (typeof loan === "string") throw new Error(loan);
      expect(cash(w, c)).toBeGreaterThan(450_000);
      cancelPurchaseLoan(w, loan);
      expect([cash(w, c), locked(w, c), free(w, c), w.ledger.lockDebt(companyAccount(c.id))]).toEqual([400_000, lockedFd, 400_000 - lockedFd, 0]);
      expect([loan.status, loan.principalFd, w.ledger.balance(loanStakeAccount(loan.id)), w.purchaseLending.madeFd]).toEqual(["closed", 0, 0, 0]);
      w.ledger.assertBalanced();
    }
  });
});

/** A small generator of its own (a linear congruence), so that the table is the same table every time. */
function draws(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648;
}
const PATHS = ["dealer", "early", "lot", "dealership", "listing"] as const;

describe("a table of orders from a fixed seed", () => {
  it.each(LOAN_WAYS)("%s: 2,400 orders with cash near what they cost; each refusal leaves the saved world as it was, each purchase keeps the ledger at zero and its buyer's cash not under it", (_name, levers) => {
    const next = draws(20_261_229);
    const pick = <T>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)]!;
    const changed: string[] = [];
    const [bought, turnedAway] = [new Map<string, number>(), new Map<string, number>()];
    const under: string[] = [];
    let [withDeposit, withSpendOnly, atTheLine] = [0, 0, 0];
    let w!: World, b!: Business;
    for (let i = 0; i < 2_400; i++) {
      if (i % 16 === 0) {
        w = world({ ...levers, ...(next() < 0.5 ? TAXED : {}) }, 100 + i);
        b = dealership(w, cents(0.95 + next() * 0.3));
      }
      const path = PATHS[i % PATHS.length]!;
      const finance = Math.floor(i / PATHS.length) % 2 === 0;
      // The dealership has nothing to sell one time in eight, and the lot and the dealer one in twenty.
      b.stock.tractor.workhorse = path === "dealership" && next() < 0.125 ? 0 : 3;
      b.stock.trailer.van = 3;
      w.usedLot.stock = path === "lot" && next() < 0.05 ? 0 : 5;
      Object.assign(w.supply.tractor, { workhorse: (path === "dealer" || path === "early") && next() < 0.05 ? 0 : 5_000 });
      w.supply.trailer.van = 5_000;
      if (w.expedite) w.expedite.byWeek = {};
      // Half the buyers have a leased truck, with a deposit of whole cents or of a fraction more, some of it spend-only.
      const c = company(w, `Buyer ${i}`, next() < 0.5);
      const truck = leased(w, c);
      if (truck) {
        truck.depositFd = pick([0, cents(next() * 8_000), next() * 8_000, 5_000.005, Math.floor(next() * 8_000) + 0.995]);
        truck.depositLockedFd = cents(truck.depositFd * pick([0, 0, 0.5, 1]));
        if (path === "listing" && next() < 0.05) truck.status = "loaded";
      }
      const replacing = truck !== undefined && next() < 0.85;
      // What the order takes, near enough to the cent: the price with its taxes or the loan's cash, and the early delivery's fee.
      let a: Buy, need: number;
      if (path === "listing") {
        const l = listed(w, next() < 0.5 ? cents(20_000 + next() * 90_000) : 20_000 + next() * 90_000, { odometer: Math.floor(next() * 700_000), milesSinceRebuild: Math.floor(next() * 90_000), builtDay: -Math.floor(next() * 2_000) }, next() < 0.2);
        const t = w.trucks[l.truckId - 1]!;
        a = { type: "buy_listing", listingId: l.id, finance };
        need = finance ? financedCashNeed(w, c, l.askFd, collateralOf(w, t), undefined, truckValue(w, t)) : l.askFd + salesTaxOn(w, l.askFd);
      } else {
        const mult = path === "dealership" ? b.markup : npcDealerMult(w);
        const price = path === "lot" ? lotPrice(w, "workhorse", "van") * mult : listPrice(w, "rig", "workhorse", "van") * mult;
        const parts = path === "lot" ? undefined : path === "dealership" ? stockParts(w, b, c.id, "rig", "workhorse", "van") : newPartsOf(w, "rig", "workhorse", "van", price);
        const worth = path === "dealership" ? listPrice(w, "rig", "workhorse", "van") : undefined;
        need = finance ? financedCashNeed(w, c, price, path === "lot" ? collateralOf(w, lotSpec(w, "van")) : NEW_TRUCK, parts, worth) : price + salesTaxOn(w, price) + newEquipmentTaxFd(w, c, parts);
        if (path === "early") {
          const q = quoteFor(w, { kind: "rig", tier: "workhorse", trailer: "van", priceFd: price, dueDay: npcDealerDays(w) });
          if (!("why" in q)) need += next() < 0.5 ? q.feeFd : q.feeFd * next();
        }
        a = { ...RIG, finance, replaceNpcLease: replacing, ...(path === "early" ? { expedite: true } : path === "lot" ? { used: true } : path === "dealership" ? { dealershipId: b.id } : {}) };
      }
      const deposit = path !== "dealership" && (replacing || path === "listing") ? (truck?.depositFd ?? 0) : 0;
      // Three in four within three cents of the line, the rest within a tenth of it; none, some or all of it spend-only.
      const near = next() < 0.75 ? Math.floor(next() * 7 - 3) / 100 : need * (next() - 0.5) * 0.2;
      const fd = Math.max(0, Math.round((need - deposit + near) * 100) / 100);
      setCash(w, c, fd, cents(fd * pick([0, next(), 1])));
      const had = [cash(w, c), locked(w, c), truck?.depositFd ?? 0, w.purchaseLoans.length];
      const before = text(w);
      const r = applyAction(w, c.id, a);
      const key = `${path}, ${finance ? "on a loan" : "for cash"}`;
      if (r.ok) {
        bought.set(key, (bought.get(key) ?? 0) + 1);
        w.ledger.assertBalanced();
        if (cash(w, c) < 0) under.push(`${key}: order ${i} leaves ${cash(w, c)}`);
        if (cash(w, c) < 0.05) atTheLine++;
        continue;
      }
      turnedAway.set(key, (turnedAway.get(key) ?? 0) + 1);
      if ((truck?.depositFd ?? 0) > 0) withDeposit++;
      if (had[1]! > 0) withSpendOnly++;
      if (text(w) !== before) changed.push(`${key}: ${r.reason}: cash, spend-only, deposit and loans ${had.join(" ")} became ${[cash(w, c), locked(w, c), truck?.depositFd ?? 0, w.purchaseLoans.length].join(" ")}`);
    }
    expect(changed).toEqual([]);
    expect(under).toEqual([]);
    for (const p of PATHS) for (const how of ["on a loan", "for cash"]) for (const n of [bought, turnedAway]) expect(n.get(`${p}, ${how}`) ?? 0).toBeGreaterThan(25);
    expect(atTheLine).toBeGreaterThan(400);
    expect(withDeposit).toBeGreaterThan(200);
    expect(withSpendOnly).toBeGreaterThan(400);
  }, 240_000);
});

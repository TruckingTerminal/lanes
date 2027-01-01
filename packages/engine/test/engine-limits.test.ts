import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, LIVE_LEVERS } from "@lanes/config";
import { botState } from "@lanes/agents";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import {
  addTruck, applyAction, askingPay, assetPriceUsd, companyAccount, createTruck, createWorld, encodeWorld, formCompany, itemPriceUsd, launchToken, managersOf, newTrailer, openLeaseOffers, openListings,
  opsCap, ordersOf, salesTaxOn, truckCap,
  type Action, type Company, type Truck, type World,
} from "../src/index.js";
import { gameRunWorld } from "./game-run-world.js";

/**
 * company.engineLimits (engineLimits.ts): for a company a person owns, the limits the page's buttons and forms hold are the
 * engine's too. For each: the order goes through with the switch off, is refused in its own words with it on, and goes
 * through with it on just inside the limit; and a game company's order goes through either way. A refusal leaves the
 * world's saved state as it was.
 */
const BASE = applyLevers(gameRunWorld(), { "breakdowns.per1000MiNew": 0, "unlockLadder.enabled": false, "unlockLadder.beta.enabled": false, "token.fees.enabled": false });
const net = buildNetwork(hubs, BASE);
const SWITCH = "company.engineLimits.enabled";
const world = (on: boolean, levers: Record<string, unknown> = {}): World => createWorld({ cfg: applyLevers(BASE, { [SWITCH]: on, ...levers }), net, feeds: neutralFeeds, seed: 7 });

let named = 0;
const company = (w: World, human = true, o: { freePath?: boolean; role?: "carrier" | "broker"; strategy?: string } = {}): Company =>
  formCompany(w, { name: `Limits ${++named}`, role: o.role ?? "carrier", homeHubId: "DAL", strategy: o.strategy ?? "test", orders: [], freePath: o.freePath ?? false, human });
const cash = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));
function setCash(w: World, c: Company, fd: number): void {
  const d = Math.round((fd - cash(w, c)) * 100) / 100;
  if (d > 0) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), d, "test");
  else if (d < 0) w.ledger.post(w.t, companyAccount(c.id), "sink:fines", -d, "test");
  w.ledger.unlock(companyAccount(c.id), w.ledger.locked(companyAccount(c.id)));
}
/** A carrier with a large yard, the stake for 30 trucks, money and `n` tractors of its own, past its first month. */
function fleet(w: World, n: number, human = true): Company {
  const c = company(w, human);
  Object.assign(c, { yard: "large", stakedFd: 100_000, createdDay: -60 });
  setCash(w, c, 5_000_000);
  for (let i = 0; i < n; i++) createTruck(w, c, "owned", "workhorse", "van");
  return c;
}
const trucks = (w: World, c: Company): Truck[] => w.trucksByCompany.get(c.id)!;
const ok = (w: World, c: Company, a: Action): void => expect(applyAction(w, c.id, a)).toEqual({ ok: true });
function refused(w: World, c: Company, a: Action, reason: string): void {
  const before = encodeWorld(w, botState(w));
  expect(applyAction(w, c.id, a)).toEqual({ ok: false, reason });
  expect(encodeWorld(w, botState(w))).toBe(before);
}
/** Hires an operations manager from the pool at the pay it asks. */
function hireManager(w: World, c: Company): void {
  const s = w.staff.find((x) => x.kind === "opsManager" && x.status === "pool")!;
  ok(w, c, { type: "offer_staff", staffId: s.id, pay: askingPay(w, s) });
}

describe("the switch", () => {
  it("is off in the base config and no live lever sets it", () => {
    expect(economyConfig.company.engineLimits).toEqual({ enabled: false, leastSaleFd: 100, maxOpenLoads: 200 });
    expect(Object.keys(LIVE_LEVERS).filter((k) => k.startsWith("company.engineLimits"))).toEqual([]);
  });
});

const NONE = "past 7 trucks, you need an operations manager";
const ANOTHER = "past 20 trucks, you need another operations manager";
const FULL = "the company is at its truck limit";
const RIG: Action = { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false };

/** A truck another company has listed for sale, without a trailer of its own. */
function listedTruck(w: World): number {
  const seller = fleet(w, 2, false);
  ok(w, seller, { type: "list_truck", truckId: trucks(w, seller)[0]!.id, askFd: 60_000, floorFd: 30_000, stepFd: 1 });
  return openListings(w).at(-1)!.id;
}
/** Another company's dealership, with rigs in stock. */
function dealership(w: World): number {
  const owner = fleet(w, 0, false);
  ok(w, owner, { type: "buy_business", kind: "dealership", hubId: "DAL" });
  const b = w.businesses.at(-1)!;
  b.stock.tractor.workhorse = 2;
  b.stock.trailer.van = 2;
  return b.id;
}
/** Each order that adds a tractor, set up in a world by the company that gives it. */
const ROUTES: [string, (w: World) => Action][] = [
  ["a new rig", () => RIG],
  ["a new tractor alone", () => ({ ...RIG, tractorOnly: true }) as Action],
  ["a rig from the used lot", () => ({ ...RIG, used: true }) as Action],
  ["a rig from a dealership's stock", (w) => ({ ...RIG, dealershipId: dealership(w) }) as Action],
  ["a new rig paid in dollars", () => ({ ...RIG, pay: "usd" }) as Action],
  ["a player's used truck", (w) => ({ type: "buy_listing", listingId: listedTruck(w) })],
  ["the lessor's truck", () => ({ type: "lease_truck", trailer: "van" })],
  [
    "a tractor leased from a player",
    (w) => {
      const lessor = fleet(w, 2, false);
      ok(w, lessor, { type: "offer_lease", truckId: trucks(w, lessor)[0]!.id, weeklyFd: 500, minWeeks: 2 });
      return { type: "take_lease", offerId: openLeaseOffers(w).at(-1)!.id };
    },
  ],
];

describe("the truck limit counts the operations managers", () => {
  for (const [name, order] of ROUTES) {
    const run = (on: boolean, n: number, human = true, managers = 0): { w: World; c: Company; a: Action } => {
      const w = world(on);
      const c = fleet(w, n, human);
      c.usd.wallet = 1e6;
      for (let i = 0; i < managers; i++) hireManager(w, c);
      return { w, c, a: order(w) };
    };
    it(`${name}: none past 7 trucks without a manager, nor past 20 with one`, () => {
      const off = run(false, 7);
      expect([opsCap(off.w, off.c), truckCap(off.w, off.c)]).toEqual([7, 30]);
      ok(off.w, off.c, off.a);
      const on = run(true, 7);
      refused(on.w, on.c, on.a, NONE);
      const under = run(true, 6);
      ok(under.w, under.c, under.a);
      const one = run(true, 20, true, 1);
      expect(managersOf(one.w, one.c.id, "opsManager").length).toBe(1);
      refused(one.w, one.c, one.a, ANOTHER);
      const inside = run(true, 19, true, 1);
      ok(inside.w, inside.c, inside.a);
    });

    it(`${name}: a game company's order goes through`, () => {
      const { w, c, a } = run(true, 7, false);
      ok(w, c, a);
    });

    it(`${name}: the yard's limit keeps its words where it is the lower`, () => {
      for (const n of [5, 7]) {
        const { w, c, a } = run(true, n); // at 7 the managers' limit is reached too, and the yard's is still the lower
        c.yard = "none";
        expect([opsCap(w, c), truckCap(w, c)]).toEqual([7, 5]);
        refused(w, c, a, FULL);
      }
    });
  }

  it("a truck that replaces the lessor's adds none, and is bought at the limit", () => {
    for (const how of ["new", "listing"] as const) {
      const w = world(true);
      const c = company(w, true, { freePath: true });
      Object.assign(c, { yard: "large", stakedFd: 100_000 });
      setCash(w, c, 5_000_000);
      for (let i = 0; i < 6; i++) createTruck(w, c, "owned", "workhorse", "van");
      expect(trucks(w, c).length).toBe(7);
      ok(w, c, how === "new" ? ({ ...RIG, replaceNpcLease: true } as Action) : { type: "buy_listing", listingId: listedTruck(w) });
    }
  });

  it("a player's used truck doesn't replace the lessor's while another replacement is on order", () => {
    const starter = (on: boolean, human = true): { w: World; c: Company; a: Action } => {
      const w = world(on);
      const c = company(w, human, { freePath: true });
      Object.assign(c, { yard: "large", stakedFd: 100_000 });
      setCash(w, c, 5_000_000);
      for (let i = 0; i < 6; i++) createTruck(w, c, "owned", "workhorse", "van");
      ok(w, c, { ...RIG, replaceNpcLease: true } as Action);
      return { w, c, a: { type: "buy_listing", listingId: listedTruck(w) } };
    };
    const off = starter(false);
    ok(off.w, off.c, off.a);
    const on = starter(true);
    refused(on.w, on.c, on.a, "a replacement truck is already on order");
    const bot = starter(true, false);
    ok(bot.w, bot.c, bot.a);
  });

  it("the lessor's truck counts the tractors on order, not the trailers", () => {
    const ordered = (on: boolean, n: number, what: Action, orders: number, yard: Company["yard"] = "large"): { w: World; c: Company } => {
      const w = world(on);
      const c = fleet(w, n);
      for (let i = 0; i < orders; i++) ok(w, c, what);
      expect(ordersOf(w, c.id).length).toBe(orders);
      c.yard = yard;
      return { w, c };
    };
    const trailer: Action = { type: "buy_trailer", trailer: "van" };
    const lease: Action = { type: "lease_truck", trailer: "van" };
    const five = ordered(true, 5, trailer, 2);
    ok(five.w, five.c, lease);
    const tractors = ordered(true, 5, RIG, 2);
    refused(tractors.w, tractors.c, lease, NONE);
    // At the yard's limit of 5 the trailers count with the switch off, as they did.
    const off = ordered(false, 3, trailer, 2, "none");
    refused(off.w, off.c, lease, FULL);
    const on = ordered(true, 3, trailer, 2, "none");
    ok(on.w, on.c, lease);
  });

  it("a player's used truck counts the tractors on order", () => {
    const ordered = (on: boolean, n: number, human = true): { w: World; c: Company; a: Action } => {
      const w = world(on);
      const c = fleet(w, n, human);
      ok(w, c, RIG);
      expect(ordersOf(w, c.id).length).toBe(1);
      return { w, c, a: { type: "buy_listing", listingId: listedTruck(w) } };
    };
    const off = ordered(false, 6);
    ok(off.w, off.c, off.a);
    const on = ordered(true, 6);
    refused(on.w, on.c, on.a, NONE);
    const under = ordered(true, 5);
    ok(under.w, under.c, under.a);
    const yard = ordered(true, 4);
    yard.c.yard = "none";
    refused(yard.w, yard.c, yard.a, FULL);
    const bot = ordered(true, 6, false);
    ok(bot.w, bot.c, bot.a);
  });
});

describe("a parked truck at the limit", () => {
  const parked = (on: boolean, running: number, human = true): { w: World; c: Company; a: Action } => {
    const w = world(on);
    const c = fleet(w, running + 2, human);
    const [a, b] = trucks(w, c);
    a!.status = "parked";
    b!.status = "listed"; // a listed truck isn't running either
    return { w, c, a: { type: "unpark_truck", truckId: a!.id } };
  };
  it("stays parked while the company runs all its managers cover", () => {
    const off = parked(false, 7);
    ok(off.w, off.c, off.a);
    const on = parked(true, 7);
    refused(on.w, on.c, on.a, NONE);
    const under = parked(true, 6);
    ok(under.w, under.c, under.a);
    const bot = parked(true, 7, false);
    ok(bot.w, bot.c, bot.a);
  });
  it("stays parked while the company runs all its yard allows", () => {
    const on = parked(true, 5);
    on.c.yard = "none";
    refused(on.w, on.c, on.a, FULL);
    const under = parked(true, 4);
    under.c.yard = "none";
    ok(under.w, under.c, under.a);
  });
});

describe("dollars and a new company", () => {
  const YOUNG = "dollars can't buy this in your company's first 30 days";
  const rich = (on: boolean, age: number, human = true, levers: Record<string, unknown> = {}): { w: World; c: Company } => {
    const w = world(on, levers);
    const c = fleet(w, 1, human);
    c.createdDay = -age;
    c.usd.wallet = 1e6;
    return { w, c };
  };
  const BUYS: [string, Action][] = [
    ["a rig", { ...RIG, pay: "usd" } as Action],
    ["a trailer", { type: "buy_trailer", trailer: "van", pay: "usd" }],
    ["a facility", { type: "buy_facility", facility: "warehouse", hubId: "DAL", pay: "usd" }],
    ["a business", { type: "buy_business", kind: "shop", hubId: "DAL", pay: "usd" }],
    ["trailer space", { type: "buy_item", item: "trailerSpace", pay: "usd" }],
  ];
  for (const [name, a] of BUYS)
    it(`${name}: none in the first 30 days`, () => {
      const off = rich(false, 29);
      ok(off.w, off.c, a);
      const on = rich(true, 29);
      refused(on.w, on.c, a, YOUNG);
      const after = rich(true, 30);
      ok(after.w, after.c, a);
      const bot = rich(true, 29, false);
      ok(bot.w, bot.c, a);
    });

  it("a small yard is sold for dollars from the first day, as the Money tab sells it; a large one isn't", () => {
    // The season's dollar cap on catalogue items is under a yard's price at the base numbers: raised here, so the order meets this rule.
    const cap = { "token.catalogue.usdWindow.capUsdPerMc": 10_000 };
    for (const on of [false, true]) {
      const { w, c } = rich(on, 0, true, cap);
      c.yard = "none";
      expect(c.usd.wallet).toBeGreaterThan(itemPriceUsd(w, "yardSmall"));
      ok(w, c, { type: "buy_item", item: "yardSmall", pay: "usd" });
      expect(c.yard).toBe("small");
    }
    const { w, c } = rich(true, 0, true, cap);
    c.yard = "none";
    refused(w, c, { type: "buy_item", item: "yardLarge", pay: "usd" }, YOUNG);
  });

  it("FD buys in the first 30 days as before", () => {
    const { w, c } = rich(true, 0);
    ok(w, c, RIG);
  });

  it("a truck only once the company has one of its own", () => {
    const starter = (on: boolean, human = true): { w: World; c: Company } => {
      const w = world(on);
      const c = company(w, human, { freePath: true });
      c.createdDay = -60;
      c.usd.wallet = 1e6;
      return { w, c };
    };
    const buy = { ...RIG, pay: "usd" } as Action;
    const replace = { ...RIG, replaceNpcLease: true, pay: "usd" } as Action;
    const off = starter(false);
    expect(off.c.usd.wallet).toBeGreaterThan(assetPriceUsd(off.w, 300_000));
    ok(off.w, off.c, buy);
    for (const a of [buy, replace]) {
      const on = starter(true);
      refused(on.w, on.c, a, "you need to own a truck before you can buy one with dollars");
    }
    const owner = starter(true);
    addTruck(owner.w, owner.c, "owned", "workhorse", "van");
    ok(owner.w, owner.c, buy);
    const bot = starter(true, false);
    ok(bot.w, bot.c, buy);
  });
});

describe("owning a truck, for dollars and for pay terms", () => {
  const BUY = { ...RIG, pay: "usd" } as Action;
  const TERMS: Action = { type: "set_pay_terms", terms: "quick" };
  const starter = (): { w: World; c: Company } => {
    const w = world(true);
    const c = company(w, true, { freePath: true });
    Object.assign(c, { createdDay: -60 });
    c.usd.wallet = 1e6;
    setCash(w, c, 100_000);
    return { w, c };
  };
  it("a tractor leased from a player counts", () => {
    const { w, c } = starter();
    const lessor = fleet(w, 2, false);
    ok(w, lessor, { type: "offer_lease", truckId: trucks(w, lessor)[0]!.id, weeklyFd: 500, minWeeks: 2 });
    ok(w, c, { type: "take_lease", offerId: openLeaseOffers(w).at(-1)!.id });
    ok(w, c, TERMS);
    ok(w, c, BUY);
  });
  it("a truck from the lessor doesn't", () => {
    const { w, c } = starter();
    createTruck(w, c, "lessor", "workhorse", "van");
    expect(trucks(w, c).map((t) => t.lease)).toEqual(["npc", "lessor"]);
    refused(w, c, TERMS, "you need to own a truck before you can choose your pay terms");
    refused(w, c, BUY, "you need to own a truck before you can buy one with dollars");
  });
});

describe("a used trailer", () => {
  it("needs a yard past one a tractor", () => {
    const buyer = (on: boolean, trailers: number, human = true): { w: World; c: Company; a: Action } => {
      const w = world(on);
      const seller = fleet(w, 1, false);
      const tr = newTrailer(w, seller, "van", "owned");
      ok(w, seller, { type: "list_trailer", trailerId: tr.id, askFd: 20_000, floorFd: 10_000, stepFd: 1 });
      const c = company(w, human);
      setCash(w, c, 1_000_000);
      for (let i = 0; i < 2; i++) createTruck(w, c, "owned", "workhorse", "van", undefined, c.homeHub, "fit");
      for (let i = 0; i < trailers; i++) newTrailer(w, c, "reefer", "owned");
      return { w, c, a: { type: "buy_listing", listingId: openListings(w).at(-1)!.id } };
    };
    const off = buyer(false, 2);
    ok(off.w, off.c, off.a);
    const on = buyer(true, 2);
    refused(on.w, on.c, on.a, "you need a yard for a spare trailer");
    const under = buyer(true, 1);
    ok(under.w, under.c, under.a);
    const yard = buyer(true, 2);
    yard.c.yard = "small";
    ok(yard.w, yard.c, yard.a);
    const bot = buyer(true, 2, false);
    ok(bot.w, bot.c, bot.a);
  });
});

describe("the only truck", () => {
  const ACTS: [string, (truckId: number) => Action, string][] = [
    ["listed for sale", (truckId) => ({ type: "list_truck", truckId, askFd: 60_000, floorFd: 30_000, stepFd: 100 }), "you can't sell your only truck"],
    ["offered for lease", (truckId) => ({ type: "offer_lease", truckId, weeklyFd: 500, minWeeks: 2 }), "you can't lease out your only truck"],
  ];
  for (const [name, act, told] of ACTS)
    it(`isn't ${name}; one of two may be`, () => {
      const run = (on: boolean, n: number, human = true): { w: World; c: Company; a: Action } => {
        const w = world(on);
        const c = fleet(w, n, human);
        return { w, c, a: act(trucks(w, c)[0]!.id) };
      };
      const off = run(false, 1);
      ok(off.w, off.c, off.a);
      const on = run(true, 1);
      refused(on.w, on.c, on.a, told);
      const two = run(true, 2);
      ok(two.w, two.c, two.a);
      const bot = run(true, 1, false);
      ok(bot.w, bot.c, bot.a);
    });
});

describe("the smallest sale of FD", () => {
  it("is 100 FD", () => {
    const seller = (on: boolean, human = true): { w: World; c: Company } => {
      const w = world(on);
      const first = company(w, false);
      setCash(w, first, 200_000);
      first.milesTotal = 1_000;
      launchToken(w);
      const c = company(w, human);
      setCash(w, c, 10_000);
      return { w, c };
    };
    const off = seller(false);
    ok(off.w, off.c, { type: "sell_fd", fd: 99.99 });
    const on = seller(true);
    refused(on.w, on.c, { type: "sell_fd", fd: 99.99 }, "the smallest sale is 100 FD");
    ok(on.w, on.c, { type: "sell_fd", fd: 100 });
    const bot = seller(true, false);
    ok(bot.w, bot.c, { type: "sell_fd", fd: 99.99 });
  });
});

describe("pay terms", () => {
  const terms = (t: "net" | "quick" | "factor"): Action => ({ type: "set_pay_terms", terms: t });
  const SHUT = "you need to own a truck before you can choose your pay terms";
  it("wait for a carrier's first truck of its own, factoring with them", () => {
    for (const t of ["net", "quick", "factor"] as const) {
      const starter = (on: boolean, human = true): { w: World; c: Company } => {
        const w = world(on);
        return { w, c: company(w, human, { freePath: true }) };
      };
      const off = starter(false);
      ok(off.w, off.c, terms(t));
      const on = starter(true);
      refused(on.w, on.c, terms(t), SHUT);
      addTruck(on.w, on.c, "owned", "workhorse", "van");
      ok(on.w, on.c, terms(t));
      const bot = starter(true, false);
      ok(bot.w, bot.c, terms(t));
    }
  });

  it("a factoring contract that is running renews or lapses without a truck", () => {
    const w = world(true);
    const c = fleet(w, 1);
    ok(w, c, terms("factor"));
    trucks(w, c)[0]!.status = "retired";
    for (const t of ["net", "quick", "factor"] as const) ok(w, c, terms(t));
    expect(c.factoring!.renew).toBe(true);
  });

  it("a brokerage takes no quick pay", () => {
    for (const human of [true, false]) {
      const w = world(true);
      const b = company(w, human, { role: "broker" });
      if (human) refused(w, b, terms("quick"), "a brokerage can't take quick pay");
      else ok(w, b, terms("quick"));
      ok(w, b, terms("net"));
      ok(w, b, terms("factor"));
    }
    const off = world(false);
    ok(off, company(off, true, { role: "broker" }), terms("quick"));
  });
});

describe("a broker order", () => {
  it("holds 200 loads open at most", () => {
    const order = (maxOpenLoads: number): Action => ({ type: "set_standing_orders", orders: [{ kind: "broker", marginPct: 0.1, maxOpenLoads }] });
    const off = world(false);
    ok(off, company(off, true, { role: "broker" }), order(201));
    const w = world(true);
    const b = company(w, true, { role: "broker" });
    refused(w, b, order(201), "a brokerage can keep at most 200 loads open");
    ok(w, b, order(200));
    ok(w, company(w, false, { role: "broker" }), order(201));
  });
});

describe("a facility", () => {
  it("is bought only with cash for its price and sales tax", () => {
    const a: Action = { type: "buy_facility", facility: "warehouse", hubId: "DAL" };
    const buyer = (on: boolean, spare: number, human = true): { w: World; c: Company } => {
      const w = world(on);
      const c = company(w, human);
      const price = w.cfg.facilities.types.warehouse.priceFd;
      setCash(w, c, price + salesTaxOn(w, price) + spare);
      return { w, c };
    };
    const off = buyer(false, -0.01);
    ok(off.w, off.c, a);
    expect(cash(off.w, off.c)).toBeCloseTo(-0.01, 9);
    const on = buyer(true, -0.01);
    refused(on.w, on.c, a, "not enough FD for the facility and its sales tax");
    const exact = buyer(true, 0);
    ok(exact.w, exact.c, a);
    expect(cash(exact.w, exact.c)).toBe(0);
    const bot = buyer(true, -0.01, false);
    ok(bot.w, bot.c, a);
  });
});

describe("one carrier for an account", () => {
  it("a second is refused before anything is made; another account's, a brokerage and a game company's are not", () => {
    const off = world(false);
    company(off, true, { strategy: "player:a" });
    expect(company(off, true, { strategy: "player:a" }).id).toBe(off.companies.length);

    const w = world(true);
    const first = company(w, true, { strategy: "player:a" });
    const before = encodeWorld(w, botState(w));
    expect(() => company(w, true, { strategy: "player:a" })).toThrow("this account already has a carrier, and each account runs just one");
    expect(encodeWorld(w, botState(w))).toBe(before);
    company(w, true, { strategy: "player:b" });
    company(w, false, { strategy: "player:a" });
    Object.assign(first, { createdDay: -400 });
    setCash(w, first, 1_000_000);
    ok(w, first, { type: "form_brokerage", name: "Desk", capitalFd: 200_000 });
    expect(w.companies.at(-1)!.strategy).toBe("brokerage:player:a");
  });
});

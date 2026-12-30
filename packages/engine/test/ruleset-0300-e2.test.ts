import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { LOAN_WAYS } from "./loan-switches.js";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  applyAction,
  companyAccount,
  createWorld,
  decodeWorld,
  encodeWorld,
  endOfLife,
  financedBase,
  financedCashNeed,
  formCompany,
  listTruck,
  lotPrice,
  monthlyFactory,
  NEW_TRUCK,
  newEquipmentTaxOn,
  newPartsOf,
  ordersOf,
  restart,
  salesTaxOn,
  scrapCreditFromDay,
  scrapCreditsOf,
  startLiquidation,
  stepHour,
  tractorPrice,
  trailerPrice,
  writeOffRig,
  type Company,
  type World,
} from "../src/index.js";

/**
 * The tax on new trucks and trailers (costs.newEquipmentTax; newEquipmentTax.ts): 5% of each new part's price on top of
 * the sales tax, at the NPC dealer and from a dealership's stock, in cash or in the purchase loan; a company's first new truck and a
 * scrap credit waive it. Nothing used owes it, and with the switch off every world is as before.
 */
const LIVE = gameRunWorld(); // a world of the game's companies, as the live levers ran before 2026-12-23 (game-run-world.ts)
const net = buildNetwork(hubs, LIVE);

// The live levers (the tax, its first-truck waiver and its scrap credits on), no breakdowns, the unlock ladder off.
const ON: EconomyConfig = {
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
};
/** The tax alone: no first-truck waiver, no credits. */
const BARE = applyLevers(ON, { "costs.newEquipmentTax.firstNewFree": false, "costs.newEquipmentTax.scrapCredit.enabled": false });
/** The tax and its scrap credits, no first-truck waiver. */
const CREDITS = applyLevers(ON, { "costs.newEquipmentTax.firstNewFree": false });
const OFF = applyLevers(ON, { "costs.newEquipmentTax.enabled": false });

const DAY = ON.time.gameMinutesPerDay;
const PCT = ON.costs.newEquipmentTax.pct;
const SALES = ON.costs.salesTax.pct;
const world = (cfg: EconomyConfig, seed = 7): World => createWorld({ cfg, net, feeds: neutralFeeds, seed });

function company(w: World, name: string, human = true, role: "carrier" | "broker" = "carrier"): Company {
  return formCompany(w, { name, role, homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human });
}
const cash = (w: World, c: Company) => w.ledger.balance(companyAccount(c.id));
const flow = (w: World, tag: string) => (w.ledger.totals.get(tag) ?? 0) / 100;
function setCash(w: World, c: Company, fd: number): void {
  const d = Math.round((fd - cash(w, c)) * 100) / 100;
  if (d > 0) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), d, "test");
  else if (d < 0) w.ledger.post(w.t, companyAccount(c.id), "sink:fines", -d, "test");
}
const rig = { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false } as const;
const P = () => ON.dealerFd.tractor.workhorse + ON.dealerFd.trailer.van; // 182,000 at the world's first index

describe("the tax on each purchase path", () => {
  it("prices the cheapest new rig at live prices: 140,000 + 42,000, 7,000 + 2,100 of tax", () => {
    const w = world(BARE);
    const c = company(w, "Rig");
    expect(tractorPrice(w, "workhorse")).toBe(140_000);
    expect(trailerPrice(w, "van")).toBe(42_000);
    const q = newEquipmentTaxOn(w, c, 140_000, 42_000);
    expect(q).toEqual({ tractorFd: 7_000, trailerFd: 2_100, totalFd: 9_100, tractorWaived: null, trailerWaived: null, tractorScrapDay: null, trailerScrapDay: null });
    // For cash, 182,000 + 12,740 sales tax + 9,100; on a loan for a company under a year old, 70,252 without the tax and
    // 31.6% of it more with it in the loan: the down payment and the stake on 9,100.
    expect(182_000 + salesTaxOn(w, 182_000) + q.totalFd).toBeCloseTo(203_840, 6);
    expect(financedCashNeed(w, c, 182_000, NEW_TRUCK, { tractorFd: 140_000, trailerFd: 42_000 })).toBeCloseTo(70_252 + 9_100 * 0.316, 6);
    expect(financedCashNeed(w, c, 182_000, NEW_TRUCK)).toBeCloseTo(70_252, 6);
  });

  it("charges a rig at the NPC dealer 5% of each part on top of the sales tax", () => {
    const w = world(BARE);
    const c = company(w, "Rig");
    setCash(w, c, 300_000);
    expect(applyAction(w, c.id, rig).ok).toBe(true);
    expect(300_000 - cash(w, c)).toBeCloseTo(P() * (1 + SALES + PCT), 6);
    expect(flow(w, "sink:new_equipment_tax")).toBeCloseTo(9_100, 6);
  });

  it("charges a tractor alone on the tractor and a trailer alone on the trailer", () => {
    const w = world(BARE);
    const c = company(w, "Parts");
    setCash(w, c, 400_000);
    expect(applyAction(w, c.id, { ...rig, tractorOnly: true }).ok).toBe(true);
    expect(400_000 - cash(w, c)).toBeCloseTo(140_000 * (1 + SALES + PCT), 6);
    const before = cash(w, c);
    expect(applyAction(w, c.id, { type: "buy_trailer", trailer: "van" }).ok).toBe(true);
    expect(before - cash(w, c)).toBeCloseTo(42_000 * (1 + SALES + PCT), 6);
    expect(flow(w, "sink:new_equipment_tax")).toBeCloseTo(7_000 + 2_100, 6);
  });

  it("charges a dealership's stock at its price, and its owner's own stock at the wholesale price", () => {
    const w = world(BARE);
    const owner = company(w, "Dealer");
    setCash(w, owner, 3_000_000);
    expect(applyAction(w, owner.id, { type: "buy_business", kind: "dealership", hubId: "DAL" }).ok).toBe(true);
    const b = w.businesses.find((x) => x.kind === "dealership")!;
    monthlyFactory(w);
    expect(b.stock.tractor.workhorse).toBeGreaterThan(1);
    expect(b.stock.trailer.van).toBeGreaterThan(1);
    const list = tractorPrice(w, "workhorse") + trailerPrice(w, "van");
    const buyer = company(w, "Buyer");
    setCash(w, buyer, 400_000);
    expect(applyAction(w, buyer.id, { ...rig, dealershipId: b.id }).ok).toBe(true);
    expect(400_000 - cash(w, buyer)).toBeCloseTo(list * b.markup * (1 + SALES + PCT), 1);
    // The owner takes a rig from its own stock: no price, no sales tax, the new tax on the wholesale price. Short of it,
    // the owner is refused and nothing moves.
    const wholesale = w.cfg.businesses.kinds.dealership.wholesaleShare;
    const tax = list * wholesale * PCT;
    const units = b.stock.tractor.workhorse;
    const kept = cash(w, owner);
    setCash(w, owner, tax - 1);
    expect(applyAction(w, owner.id, { ...rig, dealershipId: b.id })).toEqual({ ok: false, reason: "not enough FD" });
    expect(b.stock.tractor.workhorse).toBe(units);
    expect(cash(w, owner)).toBeCloseTo(tax - 1, 1);
    setCash(w, owner, kept);
    expect(applyAction(w, owner.id, { ...rig, dealershipId: b.id }).ok).toBe(true);
    expect(kept - cash(w, owner)).toBeCloseTo(tax, 1);
  });

  it.each(LOAN_WAYS)("writes it into a purchase loan with the price: the down payment and the stake on both, the sales tax in cash (%s)", (_way, levers) => {
    const BOTH = applyLevers(BARE, levers);
    const w = world(BOTH);
    const c = company(w, "Financed");
    setCash(w, c, 100_000);
    expect(applyAction(w, c.id, { ...rig, finance: true }).ok).toBe(true);
    const base = P() * (1 + PCT);
    const loan = w.purchaseLoans[0]!;
    expect(loan.originalFd).toBeCloseTo(base * 0.76, 6);
    expect(loan.stakeFd).toBeCloseTo(base * 0.76 * 0.1, 6);
    expect(100_000 - cash(w, c)).toBeCloseTo(base * (0.24 + 0.76 * 0.1) + P() * SALES, 6);
    expect(100_000 - cash(w, c)).toBeCloseTo(73_127.6, 6);
    // The tax itself is paid in full at the purchase, as with cash.
    expect(flow(w, "sink:new_equipment_tax")).toBeCloseTo(9_100, 6);
    // One FD short of it, the lender is refused before anything moves.
    const w2 = world(BOTH);
    const d = company(w2, "Short");
    setCash(w2, d, 73_127);
    expect(applyAction(w2, d.id, { ...rig, finance: true }).ok).toBe(false);
    expect(cash(w2, d)).toBe(73_127);
    expect(w2.purchaseLoans).toHaveLength(0);
    expect(ordersOf(w2, d.id)).toHaveLength(0);
    // A used truck's loan is on its price alone, and so is a new one's where the tax is waived.
    expect(financedBase(w2, d, 60_000)).toBe(60_000);
    const w3 = world(ON);
    const e = company(w3, "First");
    expect(financedBase(w3, e, P(), newPartsOf(w3, "rig", "workhorse", "van", P()))).toBe(P());
  });

  it.each(LOAN_WAYS)("with `financed` off, counts it in a purchase loan's cash at signing (%s)", (_way, levers) => {
    const CASH = applyLevers(BARE, { ...levers, "costs.newEquipmentTax.financed": false });
    const w = world(CASH);
    const c = company(w, "Loan");
    setCash(w, c, 100_000);
    expect(applyAction(w, c.id, { ...rig, finance: true }).ok).toBe(true);
    expect(100_000 - cash(w, c)).toBeCloseTo(79_352, 6);
    // One FD short of it, the lender is refused before anything moves.
    const w2 = world(CASH);
    const d = company(w2, "Short");
    setCash(w2, d, 79_351);
    const r = applyAction(w2, d.id, { ...rig, finance: true });
    expect(r.ok).toBe(false);
    expect(cash(w2, d)).toBe(79_351);
    expect(w2.purchaseLoans).toHaveLength(0);
    expect(ordersOf(w2, d.id)).toHaveLength(0);
  });

  it("counts it when a new rig replaces the NPC lease, its deposit released toward it", () => {
    const need = P() * (1 + SALES + PCT);
    for (const [have, ok] of [[need - 5_000, true], [need - 5_001, false]] as const) {
      const w = world(BARE);
      const c = formCompany(w, { name: "Lease", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: true, human: true });
      const npc = w.trucksByCompany.get(c.id)!.find((t) => t.lease === "npc")!;
      npc.depositFd = 5_000;
      setCash(w, c, have);
      expect(applyAction(w, c.id, { ...rig, replaceNpcLease: true }).ok).toBe(ok);
      if (ok) expect(cash(w, c)).toBeCloseTo(0, 6);
      else {
        expect(npc.depositFd).toBe(5_000);
        expect(cash(w, c)).toBeCloseTo(have, 6);
      }
    }
  });

  it("refuses a cash purchase short of the price and both taxes, with nothing moved; with the switch off, as before", () => {
    for (const cfg of [BARE, OFF]) {
      const w = world(cfg);
      const c = company(w, "Short");
      const have = P() * (1 + SALES + PCT) - 1;
      setCash(w, c, have);
      const supply = w.supply.tractor.workhorse;
      const r = applyAction(w, c.id, rig);
      if (cfg === BARE) {
        expect(r).toEqual({ ok: false, reason: "not enough FD" });
        expect(cash(w, c)).toBeCloseTo(have, 6);
        expect(w.supply.tractor.workhorse).toBe(supply);
        expect(ordersOf(w, c.id)).toHaveLength(0);
      } else {
        // Off: the plain cash path checks the price alone, then charges the sales tax.
        expect(r.ok).toBe(true);
        expect(have - cash(w, c)).toBeCloseTo(P() * (1 + SALES), 6);
      }
    }
  });

  it("leaves the used lot and a listing as they were", () => {
    const paid: number[] = [];
    for (const cfg of [BARE, OFF]) {
      const w = world(cfg);
      const c = company(w, "Used");
      setCash(w, c, 400_000);
      const lot = lotPrice(w, "workhorse", "van");
      expect(applyAction(w, c.id, { ...rig, used: true }).ok).toBe(true);
      expect(400_000 - cash(w, c)).toBeCloseTo(lot * (1 + SALES), 1);
      const seller = company(w, "Seller");
      const t = addTruck(w, seller, "owned", "workhorse", "van");
      const l = listTruck(w, seller.id, t, 50_000, 40_000, 1_000);
      expect(typeof l).not.toBe("string");
      const before = cash(w, c);
      expect(applyAction(w, c.id, { type: "buy_listing", listingId: (l as { id: number }).id }).ok).toBe(true);
      paid.push(400_000 - cash(w, c), before - cash(w, c));
      expect(flow(w, "sink:new_equipment_tax")).toBe(0);
    }
    expect(paid[0]).toBeCloseTo(paid[2]!, 6);
    expect(paid[1]).toBeCloseTo(paid[3]!, 6);
  });
});

describe("a company's first new truck", () => {
  it("waives the tax on the first new rig, tractor and trailer, once; a used truck before it doesn't use it up", () => {
    const w = world(ON);
    const c = company(w, "First");
    setCash(w, c, 1_000_000);
    expect(applyAction(w, c.id, { ...rig, used: true }).ok).toBe(true);
    const q = newEquipmentTaxOn(w, c, 140_000, 42_000);
    expect([q.totalFd, q.tractorWaived, q.trailerWaived]).toEqual([0, "first", "first"]);
    let before = cash(w, c);
    expect(applyAction(w, c.id, rig).ok).toBe(true);
    expect(before - cash(w, c)).toBeCloseTo(P() * (1 + SALES), 6);
    expect(w.newEquipmentTax!.firstUsed).toEqual([c.id]);
    before = cash(w, c);
    expect(applyAction(w, c.id, rig).ok).toBe(true);
    expect(before - cash(w, c)).toBeCloseTo(P() * (1 + SALES + PCT), 6);
  });

  it("is kept through a wind-up and a restart, and shared with the person's other company", () => {
    const w = world(ON);
    const c = company(w, "Person");
    const broker = company(w, "Person's brokerage", true, "broker");
    c.partnerId = broker.id;
    broker.partnerId = c.id;
    setCash(w, c, 400_000);
    expect(applyAction(w, c.id, rig).ok).toBe(true);
    expect(newEquipmentTaxOn(w, broker, 140_000, 42_000).totalFd).toBeCloseTo(9_100, 6);
    startLiquidation(w, c);
    restart(w, c);
    expect(newEquipmentTaxOn(w, c, 140_000, 42_000)).toMatchObject({ totalFd: 9_100, tractorWaived: null });
  });

  it("is once per company for an AI company", () => {
    const w = world(ON);
    const a = company(w, "AI one", false);
    const b = company(w, "AI two", false);
    setCash(w, a, 400_000);
    expect(applyAction(w, a.id, rig).ok).toBe(true);
    expect(newEquipmentTaxOn(w, a, 140_000, 42_000).totalFd).toBeCloseTo(9_100, 6);
    expect(newEquipmentTaxOn(w, b, 140_000, 42_000).totalFd).toBe(0);
  });

  it("waives a tractor bought alone, and a trailer alone never uses it", () => {
    const w = world(ON);
    const c = company(w, "Alone");
    expect(newEquipmentTaxOn(w, c, 0, 42_000)).toMatchObject({ totalFd: 2_100, trailerWaived: null });
    expect(newEquipmentTaxOn(w, c, 140_000, 0)).toMatchObject({ totalFd: 0, tractorWaived: "first" });
  });
});

describe("scrap credits", () => {
  it("a tractor held 84 days and scrapped by hand gives a credit for the next new tractor, used once", () => {
    const w = world(CREDITS);
    const c = company(w, "Scrap");
    const t = addTruck(w, c, "owned", "workhorse", "van");
    expect(t.heldFromDay).toBe(0);
    w.t += 84 * DAY;
    expect(applyAction(w, c.id, { type: "scrap_truck", truckId: t.id }).ok).toBe(true);
    expect(scrapCreditsOf(w, c.id)).toEqual([{ companyId: c.id, kind: "tractor", scrappedDay: 84, lastDay: 168, itemId: t.id }]);
    const q = newEquipmentTaxOn(w, c, 140_000, 42_000);
    expect(q).toMatchObject({ tractorFd: 0, trailerFd: 2_100, tractorWaived: "scrap", tractorScrapDay: 84, trailerWaived: null });
    setCash(w, c, 400_000);
    expect(applyAction(w, c.id, rig).ok).toBe(true);
    expect(400_000 - cash(w, c)).toBeCloseTo(P() * (1 + SALES) + 2_100, 6);
    expect(scrapCreditsOf(w, c.id)).toEqual([]);
    expect(newEquipmentTaxOn(w, c, 140_000, 0).totalFd).toBeCloseTo(7_000, 6);
  });

  it("a trailer held 84 days and scrapped gives a trailer credit; a credit can't be used by another company", () => {
    const w = world(CREDITS);
    const c = company(w, "Yard");
    const other = company(w, "Other");
    const t = addTruck(w, c, "owned", "workhorse", "van");
    const tr = w.trailers[t.trailerId - 1]!;
    w.t += 90 * DAY;
    expect(applyAction(w, c.id, { type: "scrap_truck", truckId: t.id }).ok).toBe(true);
    expect(tr.status).toBe("dropped");
    expect(applyAction(w, c.id, { type: "scrap_trailer", trailerId: tr.id }).ok).toBe(true);
    expect(scrapCreditsOf(w, c.id).map((x) => x.kind)).toEqual(["tractor", "trailer"]);
    expect(newEquipmentTaxOn(w, c, 140_000, 42_000)).toMatchObject({ totalFd: 0, tractorWaived: "scrap", trailerWaived: "scrap", trailerScrapDay: 90 });
    expect(newEquipmentTaxOn(w, other, 140_000, 42_000).totalFd).toBeCloseTo(9_100, 6);
    // A tractor ordered alone, then a trailer alone: each uses its own credit.
    setCash(w, c, 400_000);
    expect(applyAction(w, c.id, { ...rig, tractorOnly: true }).ok).toBe(true);
    expect(applyAction(w, c.id, { type: "buy_trailer", trailer: "van" }).ok).toBe(true);
    expect(400_000 - cash(w, c)).toBeCloseTo(P() * (1 + SALES), 6);
    expect(scrapCreditsOf(w, c.id)).toEqual([]);
  });

  it("isn't earned when held too short or written off in a crash, and runs out after 84 days", () => {
    const w = world(CREDITS);
    const c = company(w, "Short");
    const a = addTruck(w, c, "owned", "workhorse", "van");
    w.t += 83 * DAY;
    expect(scrapCreditFromDay(w, a)).toBe(84);
    expect(applyAction(w, c.id, { type: "scrap_truck", truckId: a.id }).ok).toBe(true);
    expect(scrapCreditsOf(w, c.id)).toEqual([]);
    const b = addTruck(w, c, "owned", "workhorse", "van");
    expect(b.heldFromDay).toBe(83);
    w.t += 100 * DAY;
    writeOffRig(w, c, b);
    expect(scrapCreditsOf(w, c.id)).toEqual([]);
    const d = addTruck(w, c, "owned", "workhorse", "van");
    w.t += 84 * DAY;
    expect(applyAction(w, c.id, { type: "scrap_truck", truckId: d.id }).ok).toBe(true);
    const k = scrapCreditsOf(w, c.id)[0]!;
    w.t = k.lastDay * DAY;
    expect(newEquipmentTaxOn(w, c, 140_000, 0).tractorWaived).toBe("scrap");
    w.t += DAY;
    expect(newEquipmentTaxOn(w, c, 140_000, 0)).toMatchObject({ totalFd: 7_000, tractorWaived: null });
  });

  it("is earned at the end of a tractor's life, and the credit that runs out first is used first", () => {
    const w = world(CREDITS);
    const c = company(w, "Worn");
    const a = addTruck(w, c, "owned", "workhorse", "van");
    w.t += 10 * DAY;
    const b = addTruck(w, c, "owned", "workhorse", "van");
    w.t += 90 * DAY;
    expect(applyAction(w, c.id, { type: "scrap_truck", truckId: b.id }).ok).toBe(true);
    w.t += 5 * DAY;
    a.rebuilds = w.cfg.assets.tractor.maxRebuilds;
    a.milesSinceRebuild = w.cfg.wear.lifeMiles;
    a.odometer = 2_000_000;
    endOfLife(w, c, a);
    expect(a.status).toBe("retired");
    expect(scrapCreditsOf(w, c.id).map((x) => x.scrappedDay)).toEqual([100, 105]);
    setCash(w, c, 400_000);
    expect(applyAction(w, c.id, { ...rig, tractorOnly: true }).ok).toBe(true);
    expect(scrapCreditsOf(w, c.id).map((x) => x.scrappedDay)).toEqual([105]);
  });

  it("uses the first-truck waiver before a credit", () => {
    const w = world(ON);
    const c = company(w, "Both");
    const t = addTruck(w, c, "owned", "workhorse", "van");
    w.t += 84 * DAY;
    expect(applyAction(w, c.id, { type: "scrap_truck", truckId: t.id }).ok).toBe(true);
    setCash(w, c, 400_000);
    expect(newEquipmentTaxOn(w, c, 140_000, 42_000)).toMatchObject({ totalFd: 0, tractorWaived: "first", trailerWaived: "first" });
    expect(applyAction(w, c.id, rig).ok).toBe(true);
    expect(scrapCreditsOf(w, c.id)).toHaveLength(1);
    expect(newEquipmentTaxOn(w, c, 140_000, 42_000)).toMatchObject({ totalFd: 2_100, tractorWaived: "scrap" });
  });

  it("survives a save and a load", () => {
    const w = world(ON);
    const c = company(w, "Saved");
    const t = addTruck(w, c, "owned", "workhorse", "van");
    setCash(w, c, 400_000);
    expect(applyAction(w, c.id, rig).ok).toBe(true);
    w.t += 84 * DAY;
    expect(applyAction(w, c.id, { type: "scrap_truck", truckId: t.id }).ok).toBe(true);
    const r = decodeWorld(encodeWorld(w), { cfg: w.cfg, net: w.net, feeds: w.feeds }).w;
    expect(r.newEquipmentTax).toEqual(w.newEquipmentTax);
    expect(r.newEquipmentTax!.firstUsed).toEqual([c.id]);
    expect(newEquipmentTaxOn(r, r.companies[c.id - 1]!, 140_000, 42_000)).toEqual(newEquipmentTaxOn(w, c, 140_000, 42_000));
  });
});

describe("the AI companies and the switch off", () => {
  /** A populated world for `days` days: its digest, and every new-equipment tax posting's payer cash just after it. */
  function run(cfg: EconomyConfig, days: number): { digest: string; after: number[]; w: World } {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_109 });
    populate(w, { freeOwnerOperators: 40, fleets: 8, brokers: 6 });
    const after: number[] = [];
    const post = w.ledger.post.bind(w.ledger);
    w.ledger.post = ((...a: Parameters<typeof post>) => {
      const moved = post(...a);
      if (a[2] === "sink:new_equipment_tax") after.push(w.ledger.balance(a[1]));
      return moved;
    }) as typeof post;
    for (let h = 0; h < days * 24; h++) stepHour(w, ruleBotHook);
    const books = w.companies.map((c) => [c.id, cash(w, c), c.delivered, c.operating]);
    const digest = createHash("sha256").update(JSON.stringify({ t: w.t, supply: w.ledger.supply(), books, days: w.metrics.days, trucks: w.trucks })).digest("hex").slice(0, 16);
    return { digest, after, w };
  }

  it("never leaves an AI company below zero by it", () => {
    const { after, w } = run(BARE, 60);
    expect(after.length).toBeGreaterThan(0);
    expect(Math.min(...after)).toBeGreaterThanOrEqual(0);
    expect(flow(w, "sink:new_equipment_tax")).toBeGreaterThan(0);
  });

  it("with the switch off, a world is the same as one whose config has no such key", () => {
    const absent = structuredClone(OFF) as unknown as { costs: Record<string, unknown> };
    delete absent.costs.newEquipmentTax;
    const off = run(OFF, 4);
    expect(run(absent as unknown as EconomyConfig, 4).digest).toBe(off.digest);
    expect(off.w.newEquipmentTax).toBeUndefined();
    expect(off.w.trucks.some((t) => "heldFromDay" in t)).toBe(false);
    expect(off.w.trailers.some((t) => "heldFromDay" in t)).toBe(false);
    expect(flow(off.w, "sink:new_equipment_tax")).toBe(0);
  });

  it("splits a rig's price by list, so a discount falls on both parts alike", () => {
    const w = world(ON);
    const parts = newPartsOf(w, "rig", "workhorse", "van", 91_000);
    expect(parts.tractorFd).toBeCloseTo(70_000, 6);
    expect(parts.trailerFd).toBeCloseTo(21_000, 6);
  });
});

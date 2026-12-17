import { describe, expect, it } from "vitest";
import { economyConfig as cfg, type EconomyConfig } from "@lanes/config";
import { neutralFeeds, syntheticCassCycle } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  applyAction,
  buildReport,
  closeSeason,
  companyAccount,
  createWorld,
  inCloseWindow,
  marketValue,
  newPrice,
  rebuildCost,
  poolCash,
  deliveryDays,
  fleetOverheadPerWeek,
  marginalOverhead,
  runDays,
} from "@lanes/engine";
import { outstandingFd } from "../src/ceiling.js";
import { net, NEW_WORKHORSE, fund, carrier } from "./engine-kit.js";

describe("season close", () => {
  it("keeps 10% of each balance, capped at 25,000 FD, and burns the rest", () => {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 6, keepLedgerEntries: true });
    const rich = carrier(w, "Rich");
    const modest = carrier(w, "Modest");
    fund(w, rich.id, 1_000_000 - w.ledger.balance(companyAccount(rich.id)));
    fund(w, modest.id, 40_000 - w.ledger.balance(companyAccount(modest.id)));
    rich.milesTotal = 1234;
    rich.delivered = 100;
    rich.onTime = 100;
    const record = closeSeason(w, 0, 364);
    const renewal = cfg.permits.carrierAuthorityFd;
    expect(w.ledger.balance(companyAccount(rich.id))).toBeCloseTo(25_000 - renewal, 2);
    expect(w.ledger.balance(companyAccount(modest.id))).toBeCloseTo(4_000 - renewal, 2);
    expect(record.burnedFd).toBeCloseTo(975_000 + 36_000, 0);
    expect(record.companiesAtCap).toBe(1);
    expect(w.ledger.entries.filter((e) => e.to === "sink:season_close")).toHaveLength(2);
    // Miles are snapshotted and reset; the reputation record decays 30%.
    expect(rich.milesHistory).toEqual([1234]);
    expect(rich.milesTotal).toBe(0);
    expect(rich.delivered).toBeCloseTo(70, 6);
  });

  it("locks permanent purchases in the last 30 days", () => {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 7 });
    const co = carrier(w, "Late Buyer", true);
    fund(w, co.id, 500_000);
    w.t = 340 * cfg.time.gameMinutesPerDay;
    expect(inCloseWindow(w)).toBe(true);
    expect(applyAction(w, co.id, { type: "buy_facility", facility: "warehouse", hubId: "DAL" }).ok).toBe(false);
    expect(applyAction(w, co.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: true }).ok).toBe(false);
    w.t = 300 * cfg.time.gameMinutesPerDay;
    expect(applyAction(w, co.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: true }).ok).toBe(true);
  });

  it("runs across a season boundary with the ledger balanced and the burn kept out of operating sinks", () => {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 8 });
    populate(w, { freeOwnerOperators: 20, fleets: 6, brokers: 2 });
    runDays(w, 365, ruleBotHook); // stepHour asserts the ledger balances every tick
    expect(w.seasonCloses).toHaveLength(1);
    const renewal = Math.min(cfg.permits.carrierAuthorityFd, cfg.permits.brokerLicenseRenewalFd);
    for (const c of w.companies) {
      const keepUpTo = Math.max(cfg.seasonClose.carryoverCapFd, c.weeklySpend.reduce((a, b) => a + b, 0));
      expect(w.ledger.balance(companyAccount(c.id))).toBeLessThanOrEqual(keepUpTo - renewal + 1e-6);
    }
    runDays(w, 5, ruleBotHook);
    const close = w.metrics.days[364]!;
    expect(close.burnFd).toBeCloseTo(w.seasonCloses[0]!.burnedFd, 0);
    expect(close.sinkByTag.season_close).toBeUndefined();
    expect(w.metrics.days[365]!.season).toBe(1);
    const r = buildReport(w);
    expect(r.seasons[0]!.ratioWithBurn).toBeGreaterThan(r.seasons[0]!.sinkFaucetRatio);
  });
});

describe("fleet overhead", () => {
  it("leaves the first three trucks free and charges each later truck its bracket", () => {
    expect(fleetOverheadPerWeek(cfg, 1)).toBe(0);
    expect(fleetOverheadPerWeek(cfg, 3)).toBe(0);
    expect(fleetOverheadPerWeek(cfg, 5)).toBe(2 * 210);
    expect(fleetOverheadPerWeek(cfg, 10)).toBe(2 * 210 + 5 * 410);
    expect(fleetOverheadPerWeek(cfg, 30)).toBe(2 * 210 + 5 * 410 + 10 * 560 + 10 * 660);
    expect(marginalOverhead(cfg, 3)).toBe(210);
    expect(marginalOverhead(cfg, 20)).toBe(660);
  });

  it("is charged weekly on operating trucks only: parking a truck takes it off the bill", () => {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 9, keepLedgerEntries: true });
    const fleet = carrier(w, "Fleet");
    const solo = carrier(w, "Solo", true);
    for (let k = 0; k < 6; k++) addTruck(w, fleet, "owned", "workhorse", "van");
    fund(w, fleet.id, 100_000);
    runDays(w, 7);
    const bills = () => w.ledger.entries.filter((e) => e.to === "sink:fleet_overhead");
    expect(bills()).toHaveLength(1); // the one-truck owner-operator pays nothing
    expect(bills()[0]).toMatchObject({ from: companyAccount(fleet.id), amount: fleetOverheadPerWeek(cfg, 6) });
    expect(applyAction(w, fleet.id, { type: "park_truck", truckId: w.trucksByCompany.get(fleet.id)![5]!.id })).toEqual({ ok: true });
    runDays(w, 7);
    expect(bills()[1]!.amount).toBe(fleetOverheadPerWeek(cfg, 5));
    expect(fleet.truckWeeks).toBe(6 + 5);
    expect(solo.overheadPaidFd).toBe(0);
  });

  it("keeps parked trucks off the road, and lets them come back", () => {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 10 });
    const fleet = carrier(w, "Fleet");
    const [a] = [addTruck(w, fleet, "owned", "workhorse", "van"), addTruck(w, fleet, "owned", "workhorse", "van")];
    applyAction(w, fleet.id, { type: "park_truck", truckId: a.id });
    expect(a.status).toBe("parked");
    runDays(w, 2);
    expect(a.status).toBe("parked");
    expect(applyAction(w, fleet.id, { type: "unpark_truck", truckId: a.id })).toEqual({ ok: true });
    expect(a.status).toBe("idle");
  });
});

describe("freight cycle", () => {
  it("replays the same demand dial for a seed and swings it both ways", () => {
    const a = syntheticCassCycle({ seed: 3 });
    const b = syntheticCassCycle({ seed: 3 });
    const series = Array.from({ length: 600 }, (_, d) => a(d));
    expect(Array.from({ length: 600 }, (_, d) => b(d))).toEqual(series);
    expect(Math.max(...series)).toBeGreaterThan(1.15);
    expect(Math.min(...series)).toBeLessThan(0.85);
    for (const v of series) expect(v).toBeGreaterThanOrEqual(0.5);
  });

  it("depreciates trucks by mileage, age and wear, and charges more to rebuild old ones", () => {
    const fresh = { ...NEW_WORKHORSE, builtDay: 0 };
    const old = { ...NEW_WORKHORSE, odometer: 500_000, builtDay: -3 * 365 };
    expect(marketValue(cfg, fresh, 0)).toBeCloseTo(newPrice(cfg, fresh), 6);
    expect(marketValue(cfg, old, 0)).toBeCloseTo(newPrice(cfg, old) * 0.35, 6);
    expect(marketValue(cfg, { ...old, milesSinceRebuild: 200_000 }, 0)).toBeCloseTo(newPrice(cfg, old) * 0.35 * 0.6, 6);
    expect(rebuildCost(cfg, old)).toBeCloseTo(2 * rebuildCost(cfg, fresh), 6);
  });

  it("delivers dealer trucks after the lead time, which grows with the national backlog", () => {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 11 });
    const co = carrier(w);
    addTruck(w, co, "owned", "workhorse", "van");
    fund(w, co.id, 200_000);
    expect(deliveryDays(w)).toBe(cfg.dealerDelivery.baseDays);
    expect(applyAction(w, co.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false })).toEqual({ ok: true });
    expect(co.firstOwnedTruckDay).toBe(0);
    for (let k = 0; k < 7; k++) applyAction(w, co.id, { type: "buy_asset", tier: "workhorse", trailer: "reefer", replaceNpcLease: false });
    expect(deliveryDays(w)).toBe(cfg.dealerDelivery.baseDays + 2); // 8 on order × 0.25 days
    // Each order's wait reflects the backlog when it was placed.
    const dueByBase = w.orders.filter((o) => o.dueDay <= cfg.dealerDelivery.baseDays).length;
    expect(dueByBase).toBeGreaterThanOrEqual(1);
    expect(dueByBase).toBeLessThan(8);
    runDays(w, cfg.dealerDelivery.baseDays - 1);
    expect(w.trucksByCompany.get(co.id)!).toHaveLength(1);
    runDays(w, 1);
    expect(w.trucksByCompany.get(co.id)!).toHaveLength(1 + dueByBase);
    runDays(w, 2);
    expect(w.trucksByCompany.get(co.id)!).toHaveLength(9);
  });

  it("sells used trucks for 95% to the seller and a 5% fee, and lets an owner-operator start on one", () => {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 12, keepLedgerEntries: true });
    const seller = carrier(w, "Seller");
    const truck = addTruck(w, seller, "owned", "workhorse", "van", false, { odometer: 400_000, milesSinceRebuild: 50_000, builtDay: -800 });
    const oo = carrier(w, "OO", true);
    fund(w, oo.id, 20_000);
    expect(applyAction(w, seller.id, { type: "list_truck", truckId: truck.id, askFd: 6_000, floorFd: 4_000, stepFd: 500 })).toEqual({ ok: true });
    const sellerBefore = w.ledger.balance(companyAccount(seller.id));
    expect(applyAction(w, oo.id, { type: "buy_listing", listingId: 1 })).toEqual({ ok: true });
    expect(w.ledger.balance(companyAccount(seller.id)) - sellerBefore).toBeCloseTo(5_700, 2);
    expect(w.ledger.entries.find((e) => e.to === "sink:market_fee")!.amount).toBeCloseTo(300, 2);
    const fleet = w.trucksByCompany.get(oo.id)!;
    expect(fleet).toEqual([truck]); // the NPC lease went back to the lessor
    expect(oo.firstOwnedTruckDay).toBe(0);
    expect(w.trucksByCompany.get(seller.id)!).toHaveLength(0);
  });

  it("lends from depositors, repossesses after two missed payments and sells the truck", () => {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 13, keepLedgerEntries: true });
    const saver = carrier(w, "Saver");
    const borrower = carrier(w, "Borrower");
    const buyer = carrier(w, "Buyer");
    addTruck(w, buyer, "owned", "workhorse", "van");
    const truck = addTruck(w, borrower, "owned", "workhorse", "van");
    fund(w, saver.id, 50_000);
    fund(w, buyer.id, 50_000);
    expect(applyAction(w, saver.id, { type: "deposit_finance", amountFd: 40_000 })).toEqual({ ok: true });
    const limit = cfg.equipmentFinance.maxLoanToValue * marketValue(cfg, truck, 0);
    expect(applyAction(w, borrower.id, { type: "borrow", truckId: truck.id, amountFd: limit * 1.1 }).ok).toBe(false);
    expect(applyAction(w, borrower.id, { type: "borrow", truckId: truck.id, amountFd: limit })).toEqual({ ok: true });
    // Spend the borrower's cash so the payments bounce.
    w.ledger.post(w.t, companyAccount(borrower.id), "sink:fuel", w.ledger.balance(companyAccount(borrower.id)), "test");
    runDays(w, 14);
    expect(w.finance.loans[0]!.missed).toBe(2);
    runDays(w, 1);
    expect(borrower.repossessions).toBe(1);
    expect(w.trucksByCompany.get(borrower.id)!).toHaveLength(0);
    const listing = w.listings.find((l) => l.sellerId === 0)!;
    expect(listing.askFd).toBeCloseTo(marketValue(cfg, truck, 15) * cfg.equipmentFinance.repoStartPctOfValue, 0);
    const cashBefore = poolCash(w);
    expect(applyAction(w, buyer.id, { type: "buy_listing", listingId: listing.id })).toEqual({ ok: true });
    expect(w.trucksByCompany.get(buyer.id)!).toContain(truck);
    expect(w.finance.loans[0]!.status).toBe("closed");
    expect(poolCash(w)).toBeGreaterThan(cashBefore);
    expect(w.finance.outstandingFd).toBeCloseTo(0, 6);
  });

  it("protects a season of working capital at the close, and runs without seasons when switched off", () => {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 14 });
    const fleet = carrier(w, "Fleet");
    fund(w, fleet.id, 200_000);
    fleet.weeklySpend = [20_000, 20_000, 20_000, 20_000];
    closeSeason(w, 0, 364);
    expect(w.ledger.balance(companyAccount(fleet.id))).toBeCloseTo(80_000 - cfg.permits.carrierAuthorityFd, 2);

    const off: EconomyConfig = { ...cfg, seasonClose: { ...cfg.seasonClose, enabled: false } };
    const v = createWorld({ cfg: off, net, feeds: neutralFeeds, seed: 15 });
    populate(v, { freeOwnerOperators: 10, fleets: 3, brokers: 1 });
    v.t = 340 * cfg.time.gameMinutesPerDay;
    expect(inCloseWindow(v)).toBe(false);
    v.t = 0;
    runDays(v, 366, ruleBotHook);
    expect(v.seasonCloses).toHaveLength(0);
    expect(v.metrics.days.every((d) => d.burnFd === 0)).toBe(true);
  });
});

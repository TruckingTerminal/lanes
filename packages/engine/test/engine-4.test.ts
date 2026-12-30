import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig as cfg, type EconomyConfig } from "@lanes/config";
import { neutralFeeds, syntheticCassCycle, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import { addTruck, applyAction, companyAccount, createWorld, runDays } from "@lanes/engine";
import { dispatchProfile, opsCap, poolOf as poolStaff } from "../src/labor.js";
import { askingPay as asking } from "../src/world.js";
import { debtToEquity, financedCashNeed, purchaseTerms, riskPremium, riskStats } from "../src/purchaseLoans.js";
import { detachTruck, truckById } from "../src/world.js";
import {
  loadFactor,
  managerEffect,
  managersNeeded,
  offerStaff,
  securityPremiumMult,
  securityTheftMult,
} from "../src/labor.js";
import {
  acceptOffer,
  contractRoom,
  contractSlots,
  contractStakeAccount,
  rejectTender,
  weeklyContracts,
} from "../src/contracts.js";
import { scaleDiscount, scaleDiscountFor } from "../src/scale.js";
import { launchTaxRate } from "../src/token.js";
import { crewFeeFd, crewOn, crewStrike, fittingsCut } from "../src/robbery.js";
import { truckValue } from "../src/dealer.js";
import { stealCargo } from "../src/risk.js";
import { dockWaitTheft } from "../src/trips.js";
import type { Contract } from "../src/types.js";
import { net, calm, fund, carrier, testLoad } from "./engine-kit.js";
import { LOAN_WAYS } from "./loan-switches.js";

describe("trucks and the money behind them (2026-10-31): leases by value, purchase loans, the free tier", () => {
  // Dear trucks (ten times the base list), so a lease's value floor and a loan's sizes stand out.
  const dear = (c: EconomyConfig): EconomyConfig => ({
    ...c,
    dealerFd: { tractor: { workhorse: 140_000, highwayPro: 320_000, flagship: 700_000 }, trailer: { van: 40_000, reefer: 100_000, flatbed: 70_000 } },
  });
  const byValue: EconomyConfig = dear({ ...calm, freeEntry: { ...calm.freeEntry, leases: { ...calm.freeEntry.leases, byValue: { ...calm.freeEntry.leases.byValue, enabled: true } } } });
  const lending: EconomyConfig = dear({ ...calm, equipmentFinance: { ...calm.equipmentFinance, purchase: { ...calm.equipmentFinance.purchase, enabled: true } } });

  it("prices an NPC lease by value: the deposit up front, a weekly floor on the truck's value, and the deposit back when it's returned", () => {
    const w = createWorld({ cfg: byValue, net, feeds: neutralFeeds, seed: 71, keepLedgerEntries: true });
    const c = carrier(w);
    const acct = companyAccount(c.id);
    addTruck(w, c, "owned", "workhorse", "van");
    const k = byValue.freeEntry.leases.byValue;
    const value = 140_000 + 100_000; // a new Workhorse and reefer at list
    fund(w, c.id, k.depositShare * value - 1 - w.ledger.balance(acct));
    expect(applyAction(w, c.id, { type: "lease_truck", trailer: "reefer" })).toEqual({ ok: false, reason: "not enough FD for the lessor's deposit" });
    fund(w, c.id, 1_000);
    const before = w.ledger.balance(acct);
    expect(applyAction(w, c.id, { type: "lease_truck", trailer: "reefer" }).ok).toBe(true);
    const leased = w.trucksByCompany.get(c.id)!.find((t) => t.lease === "lessor")!;
    expect(leased.depositFd).toBeCloseTo(k.depositShare * value, 2);
    expect(before - w.ledger.balance(acct)).toBeCloseTo(k.depositShare * value, 2);
    // Idle, it pays the floor: a share of its value, well over the flat minimum.
    runDays(w, 7);
    const rent = w.ledger.entries.filter((e) => e.ref === `rent:${leased.id}`).reduce((s, e) => s + e.amount, 0);
    expect(rent).toBeCloseTo(k.weeklyShareOfValue * value, 2);
    expect(rent).toBeGreaterThan(byValue.freeEntry.leases.minWeeklyFd);
    runDays(w, byValue.freeEntry.leases.minTermDays);
    const id = leased.id;
    expect(applyAction(w, c.id, { type: "return_lease", truckId: id }).ok).toBe(true);
    const back = w.ledger.entries.filter((e) => e.from === "faucet:lease_deposit" && e.ref === `deposit:${id}`).reduce((s, e) => s + e.amount, 0);
    expect(back).toBeCloseTo(k.depositShare * value, 2);
    w.ledger.assertBalanced();
  });

  it("holds the free path's deposit back from its settlements, and pays it back when an owned truck replaces the lease", () => {
    const w = createWorld({ cfg: byValue, net, feeds: neutralFeeds, seed: 73, keepLedgerEntries: true });
    populate(w, { freeOwnerOperators: 30, fleets: 4, brokers: 3 });
    const k = byValue.freeEntry.leases.byValue;
    const due = k.depositShare * k.starterValueShare * (140_000 + 40_000);
    runDays(w, 20, ruleBotHook);
    const starters = w.trucks.filter((t) => t.lease === "npc" && t.companyId !== 0);
    expect(starters.length).toBeGreaterThan(10);
    for (const t of starters) {
      expect(t.depositDueFd).toBeCloseTo(due, 2);
      expect(t.depositFd).toBeLessThanOrEqual(due + 1e-6);
    }
    const held = starters.filter((t) => t.depositFd > 0);
    expect(held.length).toBeGreaterThan(0);
    // A free owner-operator buys its first truck: the lease goes back and so does the deposit.
    const t = held.find((x) => x.status === "idle") ?? held[0]!;
    const c = w.companies[t.companyId - 1]!;
    const deposit = t.depositFd;
    fund(w, c.id, 400_000);
    expect(applyAction(w, c.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: true }).ok).toBe(true);
    runDays(w, 60, ruleBotHook);
    expect(t.lease).toBe("owned");
    const back = w.ledger.entries.filter((e) => e.from === "faucet:lease_deposit" && e.ref === `deposit:${t.id}`).reduce((s, e) => s + e.amount, 0);
    expect(back).toBeGreaterThanOrEqual(deposit - 1e-6);
    expect(t.depositFd).toBe(0);
    w.ledger.assertBalanced();
  });

  it("finances a truck on the NPC lender: the down payment and stake from the buyer, weekly payments, the truck as security, and taken back on default", () => {
    const w = createWorld({ cfg: lending, net, feeds: neutralFeeds, seed: 72, keepLedgerEntries: true });
    const c = carrier(w);
    const acct = companyAccount(c.id);
    const price = 140_000 + 40_000; // a Workhorse and van at list
    const terms = purchaseTerms(w, c);
    fund(w, c.id, financedCashNeed(w, c, price) + 10 - w.ledger.balance(acct));
    expect(applyAction(w, c.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false })).toEqual({ ok: false, reason: "not enough FD" });
    expect(applyAction(w, c.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false, finance: true }).ok).toBe(true);
    const loan = w.purchaseLoans[0]!;
    expect(loan.originalFd).toBeCloseTo(price * (1 - terms.downShare), 2);
    expect(w.ledger.balance(`co:loanstake:${loan.id}`)).toBeCloseTo(loan.originalFd * lending.equipmentFinance.purchase.stakeShare, 2);
    expect(w.ledger.balance(acct)).toBeCloseTo(10, 1);
    // Cash for the payments; the truck arrives and secures its loan.
    fund(w, c.id, 30_000);
    runDays(w, 45);
    const truck = w.trucksByCompany.get(c.id)!.find((t) => t.lease === "owned")!;
    expect(loan.truckId).toBe(truck.id);
    expect(loan.status).toBe("active");
    expect(loan.principalFd).toBeLessThan(loan.originalFd - 5 * (loan.originalFd / loan.termWeeks));
    expect(w.purchaseLending.interestFd).toBeGreaterThan(0);
    // Broke, with an old truck worth less than it owes: two missed payments, then the lender takes it.
    w.ledger.post(w.t, acct, "sink:permits", w.ledger.balance(acct), "test");
    truck.odometer = 950_000;
    runDays(w, 21);
    expect(w.purchaseLending.defaults).toBe(1);
    expect(w.purchaseLending.seized).toBe(1);
    expect(truck.status).toBe("retired");
    expect(w.trucksByCompany.get(c.id)!.length).toBe(0);
    expect(w.purchaseLending.stakeSlashedFd).toBeGreaterThan(0);
    expect(w.purchaseLending.writtenOffFd).toBeGreaterThan(0);
    expect(w.ledger.balance(`co:loanstake:${loan.id}`)).toBeCloseTo(0, 2);
    expect(loan.status).toBe("closed");
    w.ledger.assertBalanced();
  });

  it("risk pricing (purchase.risk, off by default): a thin borrower pays a premium on its leverage, and in a bust the covenant defaults it on the first miss", () => {
    expect(cfg.equipmentFinance.purchase.risk.enabled).toBe(false);
    const risky: EconomyConfig = { ...lending, equipmentFinance: { ...lending.equipmentFinance, purchase: { ...lending.equipmentFinance.purchase, risk: { ...lending.equipmentFinance.purchase.risk, enabled: true } } } };
    // A bust all the way through: the freight cycle at 0.8, under the covenant's 0.9.
    const w = createWorld({ cfg: risky, net, feeds: { ...neutralFeeds, cycle: () => 0.8 }, seed: 72, keepLedgerEntries: true });
    const c = carrier(w);
    const acct = companyAccount(c.id);
    const price = 140_000 + 40_000;
    fund(w, c.id, financedCashNeed(w, c, price) + 10 - w.ledger.balance(acct));
    expect(debtToEquity(w, c)).toBe(0);
    expect(applyAction(w, c.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false, finance: true }).ok).toBe(true);
    const loan = w.purchaseLoans[0]!;
    expect(debtToEquity(w, c)).toBeGreaterThan(risky.equipmentFinance.purchase.risk.freeDebtToEquity);
    // Cash for two or three weeks of payments, well under the covenant's eight: a premium and a breach every week.
    fund(w, c.id, 6_000);
    const premium = riskPremium(w, c);
    expect(premium.breach).toBe(true);
    expect(premium.rate).toBeGreaterThan(risky.equipmentFinance.purchase.risk.covenant.premium);
    for (let d = 0; d < 70 && w.purchaseLending.defaults === 0; d++) runDays(w, 1);
    expect(w.ledger.entries.some((e) => e.to === "sink:loan_risk" && e.ref === `loan:${loan.id}`)).toBe(true);
    expect(riskStats(w).premiumFd).toBeGreaterThan(0);
    expect(riskStats(w).breachWeeks).toBeGreaterThan(0);
    // The first miss defaulted it, not the second.
    expect(w.purchaseLending.defaults).toBe(1);
    expect(loan.missed).toBe(1);
    expect(riskStats(w).covenantDefaults).toBe(1);
    w.ledger.assertBalanced();
  });

  it.each(LOAN_WAYS)("settles a purchase loan from the owner's cash when its truck leaves (a sale, a trade-in, a write-off), and gives the stake back (%s)", (_way, levers) => {
    const w = createWorld({ cfg: applyLevers(lending, levers), net, feeds: neutralFeeds, seed: 74, keepLedgerEntries: true });
    const c = carrier(w);
    const acct = companyAccount(c.id);
    fund(w, c.id, 300_000);
    expect(applyAction(w, c.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false, finance: true }).ok).toBe(true);
    runDays(w, 45);
    const loan = w.purchaseLoans[0]!;
    const truck = truckById(w, loan.truckId);
    const stake = w.ledger.balance(`co:loanstake:${loan.id}`);
    const owed = loan.principalFd;
    const cash = w.ledger.balance(acct);
    detachTruck(w, truck);
    expect(loan.status).toBe("repaid");
    expect(w.ledger.balance(`co:loanstake:${loan.id}`)).toBe(0);
    expect(w.ledger.balance(acct)).toBeCloseTo(cash - owed + stake, 2);
    w.ledger.assertBalanced();
  });

  it("the free tier: spend-only earnings until a truck is owned, or no free path at all after launch", () => {
    const run = (mode: "spendOnly" | "none") => {
      const c: EconomyConfig = { ...calm, seasonClose: { ...calm.seasonClose, enabled: false }, freeEntry: { ...calm.freeEntry, freePath: mode }, token: { ...calm.token, enabled: true, betaYears: 0.05, newCompanies: { ...calm.token.newCompanies, perWeek: 5 } } };
      const w = createWorld({ cfg: c, net, feeds: neutralFeeds, seed: 75 });
      populate(w, { freeOwnerOperators: 30, fleets: 4, brokers: 3 });
      runDays(w, 50, ruleBotHook);
      return w;
    };
    const spend = run("spendOnly");
    expect(spend.token.launchDay).not.toBeNull();
    const onFreePath = spend.companies.filter((x) => (spend.trucksByCompany.get(x.id) ?? []).some((t) => t.lease === "npc"));
    expect(onFreePath.some((x) => x.freePathLockedFd > 0)).toBe(true);
    // Spending draws the lock down as it happens (ledger.ts); the free path's counter is clamped to it at the unlock.
    for (const x of onFreePath) expect(spend.ledger.locked(companyAccount(x.id))).toBeGreaterThanOrEqual(0);
    // Off the free path (its own truck arrived): what it earned there is sellable again.
    const graduated = spend.companies.filter((y) => y.freePath && y.firstOwnedTruckDay !== null && !(spend.trucksByCompany.get(y.id) ?? []).some((t) => t.lease === "npc"));
    expect(graduated.length).toBeGreaterThan(0);
    for (const x of graduated) expect(x.freePathLockedFd).toBe(0);
    const none = run("none");
    const newcomers = none.companies.filter((x) => x.strategy.startsWith("new:") || x.strategy.startsWith("farm:new-"));
    expect(newcomers.length).toBeGreaterThan(0);
    for (const x of newcomers) {
      expect(x.freePath).toBe(false);
      expect((none.trucksByCompany.get(x.id) ?? []).some((t) => t.lease === "npc")).toBe(false);
    }
  });

  it("replays exactly from the seed with leases by value, purchase loans and the spend-only free tier on", () => {
    const all: EconomyConfig = {
      ...lending,
      seasonClose: { ...calm.seasonClose, enabled: false },
      freeEntry: { ...byValue.freeEntry, freePath: "spendOnly" },
      token: { ...calm.token, enabled: true, betaYears: 0.05, newCompanies: { ...calm.token.newCompanies, perWeek: 3 } },
    };
    const run = () => {
      const w = createWorld({ cfg: all, net, feeds: { ...neutralFeeds, cycle: syntheticCassCycle({ seed: 76 }) }, seed: 76 });
      populate(w, { freeOwnerOperators: 30, fleets: 6, brokers: 3 });
      runDays(w, 45, ruleBotHook);
      return { supply: w.ledger.supply(), loans: w.purchaseLoans.map((l) => [l.borrowerId, l.principalFd, l.status]), deposits: w.trucks.map((t) => t.depositFd), prices: w.token.priceHistory };
    };
    expect(run()).toEqual(run());
  });
});

describe("staff, sales and direct freight (2026-10-31): the ladder, the optional roles, stake-backed contracts, scale and the early-sale tax", () => {
  const ladderCfg: EconomyConfig = {
    ...calm,
    labor: {
      ...calm.labor,
      owner: { ...calm.labor.owner, span: 2 },
      dispatcher: { ...calm.labor.dispatcher, span: [10, 10] },
      ladder: { ...calm.labor.ladder, enabled: true },
      managers: { ...calm.labor.managers, enabled: true, roles: true, ops: { ...calm.labor.managers.ops, requiredAbove: 7, span: 20 }, maint: { ...calm.labor.managers.maint, requiredAbove: 4, span: 15 } },
    },
  };

  it("the ladder: full strength to half a span, sliding to 70% at a full one (less for the skilled); the whole fleet counts against each span", () => {
    const w = createWorld({ cfg: ladderCfg, net, feeds: neutralFeeds, seed: 81 });
    expect(loadFactor(w, 0.5, 0)).toBe(1);
    expect(loadFactor(w, 0.75, 0)).toBeCloseTo(0.85, 9);
    expect(loadFactor(w, 1, 0)).toBeCloseTo(0.7, 9);
    expect(loadFactor(w, 1, 1)).toBeCloseTo(0.85, 9);
    expect(managersNeeded(w, "ops", 7)).toBe(0);
    expect(managersNeeded(w, "ops", 8)).toBe(1);
    expect(managersNeeded(w, "ops", 20)).toBe(1);
    expect(managersNeeded(w, "ops", 21)).toBe(2);
    expect(managersNeeded(w, "maint", 4)).toBe(0);
    expect(managersNeeded(w, "maint", 5)).toBe(1);
    expect(managersNeeded(w, "maint", 16)).toBe(2);
    const c = carrier(w);
    expect(opsCap(w, c)).toBe(7);
    // Dispatch: one dispatcher on a full span of trucks works worse than the same team on half of it.
    for (let i = 0; i < 12; i++) addTruck(w, c, "owned", "workhorse", "van");
    const d = poolStaff(w, "dispatcher").sort((a, b) => a.skill - b.skill)[0]!;
    expect(offerStaff(w, c, d, asking(w, d) * 1.2, 0)).toBeNull();
    const full = dispatchProfile(w, c, 12).skill;
    const half = dispatchProfile(w, c, 7).skill;
    expect(full).toBeLessThan(half);
  });

  it("the optional roles: a CEO lifts every manager's edge, a security manager cuts theft odds and the premium", () => {
    const w = createWorld({ cfg: ladderCfg, net, feeds: neutralFeeds, seed: 82 });
    const c = carrier(w);
    for (let i = 0; i < 6; i++) addTruck(w, c, "owned", "workhorse", "van");
    fund(w, c.id, 200_000);
    expect(securityTheftMult(w, c)).toBe(1);
    const sec = poolStaff(w, "securityManager").sort((a, b) => b.skill - a.skill)[0]!;
    expect(offerStaff(w, c, sec, asking(w, sec) * 1.2, 0)).toBeNull();
    const alone = managerEffect(w, c, "securityManager");
    expect(alone).toBeGreaterThan(0);
    expect(securityTheftMult(w, c)).toBeCloseTo(1 - ladderCfg.labor.managers.security.theftCut * alone, 9);
    expect(securityPremiumMult(w, c)).toBeLessThan(1);
    const ceo = poolStaff(w, "ceo").sort((a, b) => b.skill - a.skill)[0]!;
    expect(offerStaff(w, c, ceo, asking(w, ceo) * 1.2, 0)).toBeNull();
    expect(managerEffect(w, c, "securityManager")).toBeCloseTo(Math.min(1, alone * (1 + ladderCfg.labor.managers.ceo.boost * ceo.skill)), 9);
  });

  it("direct freight: contracts only with a sales rep, up to what the fleet hauls; a performance stake, slashed to make the shipper whole, back at the end", () => {
    const direct: EconomyConfig = { ...ladderCfg, contracts: { ...ladderCfg.contracts, direct: { ...ladderCfg.contracts.direct, enabled: true } } };
    const w = createWorld({ cfg: direct, net, feeds: neutralFeeds, seed: 83, keepLedgerEntries: true });
    const c = carrier(w);
    for (let i = 0; i < 3; i++) addTruck(w, c, "owned", "workhorse", "van");
    fund(w, c.id, 500_000);
    expect(contractSlots(w, c)).toBe(0);
    expect(contractRoom(w, c, "van")).toBe(3 * direct.contracts.direct.loadsPerTruckWeek);
    expect(contractRoom(w, c, "reefer")).toBe(0);
    const rep = poolStaff(w, "salesRep")[0]!;
    expect(offerStaff(w, c, rep, asking(w, rep) * 1.2, 0)).toBeNull();
    expect(contractSlots(w, c)).toBe(direct.labor.managers.sales.contractsEach);
    const lane = w.net.lanesFrom[c.homeHub]![0]!;
    const k: Contract = { id: w.nextContractId++, carrierId: c.id, origin: c.homeHub, dest: lane.dest, laneId: lane.id, equipment: "van", originPlace: PLACE_OF_HUB[c.homeHub]!, destPlace: PLACE_OF_HUB[lane.dest]!, ratePerMile: 3, loadsPerWeek: 2, startDay: 0, endDay: 0, offerExpiresDay: 7, tendered: 0, accepted: 0, acceptance: 1, cut: false, status: "offered", stakeFd: 0 };
    w.contracts.push(k);
    expect(acceptOffer(w, c, k)).toBeNull();
    const stake = direct.contracts.direct.stakeWeeks * 2 * lane.miles * 3;
    expect(w.ledger.balance(contractStakeAccount(k.id))).toBeCloseTo(stake, 2);
    expect(contractRoom(w, c, "van")).toBe(3 * direct.contracts.direct.loadsPerTruckWeek - 2);
    // A tender turned down: the stake pays what moving it at spot cost over the contract, plus the fee.
    const load = { ...testLoad(w, lane), contractId: k.id, tenderedTo: c.id, bookNow: 4, miles: lane.miles };
    rejectTender(w, load);
    const owed = (4 - 3 + direct.contracts.direct.failFee * 3) * lane.miles;
    expect(w.ledger.balance(contractStakeAccount(k.id))).toBeCloseTo(stake - owed, 2);
    // The term ends: what's left comes back.
    const before = w.ledger.balance(companyAccount(c.id));
    k.endDay = 0;
    weeklyContracts(w);
    expect(k.status).toBe("ended");
    expect(w.ledger.balance(contractStakeAccount(k.id))).toBe(0);
    expect(w.ledger.balance(companyAccount(c.id))).toBeCloseTo(before + stake - owed, 2);
    w.ledger.assertBalanced();
  });

  it("scale discounts: nothing to five trucks, 1% at ten, a straight line to 10% at fifty, on fuel, the NPC dealer and a clean fleet's insurance", () => {
    const scaled: EconomyConfig = { ...calm, scaleDiscounts: { ...calm.scaleDiscounts, enabled: true } };
    const w = createWorld({ cfg: scaled, net, feeds: neutralFeeds, seed: 84 });
    expect(scaleDiscountFor(w, 5)).toBe(0);
    expect(scaleDiscountFor(w, 6)).toBeCloseTo(0.002, 9);
    expect(scaleDiscountFor(w, 10)).toBeCloseTo(0.01, 9);
    expect(scaleDiscountFor(w, 30)).toBeCloseTo(0.055, 9);
    expect(scaleDiscountFor(w, 50)).toBeCloseTo(0.1, 9);
    expect(scaleDiscountFor(w, 90)).toBeCloseTo(0.1, 9);
    const big = carrier(w, "Big");
    for (let i = 0; i < 30; i++) addTruck(w, big, "owned", "workhorse", "van");
    const small = carrier(w, "Small");
    addTruck(w, small, "owned", "workhorse", "van");
    expect(scaleDiscount(w, big)).toBeCloseTo(0.055, 9);
    expect(scaleDiscount(w, small)).toBe(0);
  });

  it("the early-sale tax: 75% at launch, falling in a line to the normal fee over its days; contract theft can be switched off", () => {
    const early: EconomyConfig = { ...calm, token: { ...calm.token, enabled: true, exchange: { ...calm.token.exchange, launchTax: { ...calm.token.exchange.launchTax, enabled: true } } }, fraud: { ...calm.fraud, theft: { ...calm.fraud.theft, byCarrier: false } } };
    const w = createWorld({ cfg: early, net, feeds: neutralFeeds, seed: 85 });
    const k = early.token.exchange;
    expect(launchTaxRate(w)).toBe(0); // not launched
    w.token.launchDay = 0;
    expect(launchTaxRate(w)).toBeCloseTo(k.launchTax.startPct, 9);
    w.t = (k.launchTax.days / 2) * early.time.gameMinutesPerDay;
    expect(launchTaxRate(w)).toBeCloseTo(k.launchTax.startPct - (k.launchTax.startPct - k.sellFeePct) / 2, 9);
    w.t = k.launchTax.days * early.time.gameMinutesPerDay;
    expect(launchTaxRate(w)).toBe(0);
    const c = carrier(w);
    const t = addTruck(w, c, "owned", "workhorse", "van");
    expect(applyAction(w, c.id, { type: "steal_load", truckId: t.id })).toEqual({ ok: false, reason: "carriers can't steal the loads they haul" });
  });

  it("replays exactly from the seed with the ladder, the roles, direct freight, scale discounts, the early-sale tax and the truck money on", () => {
    const all: EconomyConfig = {
      ...ladderCfg,
      dealerFd: { tractor: { workhorse: 140_000, highwayPro: 320_000, flagship: 700_000 }, trailer: { van: 40_000, reefer: 100_000, flatbed: 70_000 } },
      seasonClose: { ...calm.seasonClose, enabled: false },
      contracts: { ...ladderCfg.contracts, direct: { ...ladderCfg.contracts.direct, enabled: true } },
      scaleDiscounts: { ...calm.scaleDiscounts, enabled: true },
      equipmentFinance: { ...calm.equipmentFinance, purchase: { ...calm.equipmentFinance.purchase, enabled: true } },
      freeEntry: { ...calm.freeEntry, leases: { ...calm.freeEntry.leases, byValue: { ...calm.freeEntry.leases.byValue, enabled: true } } },
      fraud: { ...calm.fraud, theft: { ...calm.fraud.theft, byCarrier: false } },
      token: { ...calm.token, enabled: true, betaYears: 0.05, exchange: { ...calm.token.exchange, launchTax: { ...calm.token.exchange.launchTax, enabled: true } } },
    };
    const run = () => {
      const w = createWorld({ cfg: all, net, feeds: { ...neutralFeeds, cycle: syntheticCassCycle({ seed: 86 }) }, seed: 86 });
      populate(w, { freeOwnerOperators: 30, fleets: 8, brokers: 3 });
      runDays(w, 50, ruleBotHook);
      const roles = w.staff.filter((s) => s.status === "employed" && (s.kind === "salesRep" || s.kind === "securityManager" || s.kind === "ceo")).map((s) => [s.kind, s.companyId]);
      return { supply: w.ledger.supply(), roles, contracts: w.contracts.map((k) => [k.carrierId, k.status, k.stakeFd]), prices: w.token.priceHistory };
    };
    const a = run();
    expect(a).toEqual(run());
  });
});

describe("hired robbers (2026-10-31): player against player, in the open", () => {
  const robbers: EconomyConfig = { ...calm, robbery: { ...calm.robbery, enabled: true, protectDays: 0 } };

  it("hires a crew against another company's truck: the fee a sink, the hire on the public feed, the owner warned; not your own, not a new company, not without stake", () => {
    const w = createWorld({ cfg: { ...robbers, robbery: { ...robbers.robbery, protectDays: 30 } }, net, feeds: neutralFeeds, seed: 91, keepLedgerEntries: true });
    const hirer = carrier(w, "Hirer");
    const victim = carrier(w, "Victim");
    const mine = addTruck(w, hirer, "owned", "workhorse", "van");
    const target = addTruck(w, victim, "owned", "workhorse", "van");
    expect(applyAction(w, hirer.id, { type: "hire_crew", truckId: mine.id })).toEqual({ ok: false, reason: "that's your own truck" });
    expect(applyAction(w, hirer.id, { type: "hire_crew", truckId: target.id })).toEqual({ ok: false, reason: "that company is too new to be a target" });
    runDays(w, 30);
    fund(w, hirer.id, 50_000);
    const fee = crewFeeFd(w, target);
    const before = w.ledger.balance(companyAccount(hirer.id));
    expect(applyAction(w, hirer.id, { type: "hire_crew", truckId: target.id })).toEqual({ ok: true });
    expect(before - w.ledger.balance(companyAccount(hirer.id))).toBeCloseTo(fee, 2);
    expect(crewOn(w, target.id)?.hirerId).toBe(hirer.id);
    expect(w.robbery.feed.at(-1)!.kind).toBe("hire");
    expect(applyAction(w, hirer.id, { type: "hire_crew", truckId: target.id })).toEqual({ ok: false, reason: "a crew is already on that truck" });
    // A hirer with nothing at stake can't.
    const broke = carrier(w, "Broke");
    w.ledger.post(w.t, companyAccount(broke.id), "sink:permits", w.ledger.balance(companyAccount(broke.id)), "test");
    const other = addTruck(w, victim, "owned", "workhorse", "van");
    expect(applyAction(w, broke.id, { type: "hire_crew", truckId: other.id })).toEqual({ ok: false, reason: "your company isn't worth enough for a crew on that truck" });
    // The window runs out: the crew gives up.
    runDays(w, robbers.robbery.windowDays + 1);
    expect(w.robbery.jobs[0]!.status).toBe("missed");
    w.ledger.assertBalanced();
  });

  it("a crew strikes a truck asleep in a corridor outside a truck stop: the load and the rig are taken, the hirer paid the fence's washed share; never at a truck stop", () => {
    const sure: EconomyConfig = { ...robbers, robbery: { ...robbers.robbery, odds: 10, maxOdds: 1, rigShare: 1 } };
    const w = createWorld({ cfg: sure, net, feeds: neutralFeeds, seed: 92, keepLedgerEntries: true });
    const hirer = carrier(w, "Hirer");
    const victim = carrier(w, "Victim");
    addTruck(w, hirer, "owned", "workhorse", "van");
    const target = addTruck(w, victim, "owned", "workhorse", "van");
    fund(w, hirer.id, 50_000);
    expect(applyAction(w, hirer.id, { type: "hire_crew", truckId: target.id }).ok).toBe(true);
    crewStrike(w, target, victim, "truckStop", 3);
    expect(crewOn(w, target.id)).toBeDefined(); // out of reach at a truck stop
    crewStrike(w, target, victim, "shoulder", 1.2);
    expect(crewOn(w, target.id)).toBeDefined(); // not a corridor
    const value = truckValue(w, target);
    const before = w.ledger.balance(companyAccount(hirer.id));
    crewStrike(w, target, victim, "shoulder", 3);
    expect(crewOn(w, target.id)).toBeUndefined();
    expect(w.robbery.jobs[0]!.status).toBe("hit");
    expect(target.status).toBe("retired");
    expect(w.robbery.stats.rigsTaken).toBe(1);
    expect(w.ledger.balance(companyAccount(hirer.id)) - before).toBeCloseTo(sure.robbery.rigFenceShare * value * (1 - sure.robbery.washFee), 2);
    expect(w.robbery.feed.at(-1)!.kind).toBe("hit");
    // The victim can't be targeted again inside the cooldown.
    const next = addTruck(w, victim, "owned", "workhorse", "van");
    expect(applyAction(w, hirer.id, { type: "hire_crew", truckId: next.id })).toEqual({ ok: false, reason: "that company was hit too recently" });
    w.ledger.assertBalanced();
  });

  it("security fittings: up to three a truck, each bought once (a sink), each cutting a crew's odds", () => {
    const w = createWorld({ cfg: robbers, net, feeds: neutralFeeds, seed: 93, keepLedgerEntries: true });
    const c = carrier(w);
    const t = addTruck(w, c, "owned", "workhorse", "van");
    fund(w, c.id, 20_000);
    expect(fittingsCut(w, t)).toBe(0);
    expect(applyAction(w, c.id, { type: "fit_security", truckId: t.id, item: "tracker" })).toEqual({ ok: true });
    expect(applyAction(w, c.id, { type: "fit_security", truckId: t.id, item: "tracker" })).toEqual({ ok: false, reason: "already fitted" });
    expect(applyAction(w, c.id, { type: "fit_security", truckId: t.id, item: "locks" })).toEqual({ ok: true });
    expect(applyAction(w, c.id, { type: "fit_security", truckId: t.id, item: "camera" })).toEqual({ ok: true });
    const k = robbers.security.items;
    expect(fittingsCut(w, t)).toBeCloseTo(k.tracker.cut + k.locks.cut + k.camera.cut, 9);
    expect(w.robbery.stats.fittingsFd).toBeCloseTo(k.tracker.fd + k.locks.fd + k.camera.fd, 2);
  });

  it("replays exactly from the seed with the bots hiring crews and fitting security", () => {
    const run = () => {
      const w = createWorld({ cfg: robbers, net, feeds: { ...neutralFeeds, cycle: syntheticCassCycle({ seed: 94 }) }, seed: 94 });
      populate(w, { freeOwnerOperators: 40, fleets: 10, brokers: 4 });
      runDays(w, 45, ruleBotHook);
      return { supply: w.ledger.supply(), jobs: w.robbery.jobs.map((j) => [j.hirerId, j.truckId, j.status]), stats: { ...w.robbery.stats } };
    };
    const a = run();
    expect(a.stats.hires).toBeGreaterThan(0);
    expect(a).toEqual(run());
  });
});

describe("theft gaps (2026-10-31): claims move the insurance market; a closed dock's night is a night in the open", () => {
  const gaps: EconomyConfig = { ...calm, theft: { ...calm.theft, enabled: true, claimsMoveMarket: true, dockWaits: true, oddsPerLoadedNight: 10 } };

  it("a cargo theft counts toward the insurers' loss ratio", () => {
    const w = createWorld({ cfg: gaps, net, feeds: neutralFeeds, seed: 95 });
    const c = carrier(w);
    const t = addTruck(w, c, "owned", "workhorse", "van");
    const lane = w.net.lanesFrom[t.hub]![0]!;
    const load = { ...testLoad(w, lane), cargoValue: 50_000, status: "assigned" as const, carrierId: c.id, truckId: t.id };
    w.loads.set(load.id, load);
    t.loadId = load.id;
    t.status = "loaded";
    const before = w.insuranceMarket.claims.at(-1)!;
    stealCargo(w, t, c, load);
    expect(w.insuranceMarket.claims.at(-1)! - before).toBeCloseTo(50_000 - gaps.safety.crash.cargoDeductibleFd, 2);
  });

  it("a loaded truck that waits out a night at a closed dock can be robbed there; a short wait can't", () => {
    const w = createWorld({ cfg: gaps, net, feeds: neutralFeeds, seed: 96 });
    const c = carrier(w);
    const t = addTruck(w, c, "owned", "workhorse", "van");
    const lane = w.net.lanesFrom[t.hub]![0]!;
    const load = { ...testLoad(w, lane), cargoValue: 60_000, status: "assigned" as const, carrierId: c.id, truckId: t.id };
    w.loads.set(load.id, load);
    t.loadId = load.id;
    t.status = "loaded";
    expect(dockWaitTheft(w, t, load, 3 * 60)).toBe(false);
    expect(t.loadId).toBe(load.id);
    expect(dockWaitTheft(w, t, load, 12 * 60)).toBe(true);
    expect(t.loadId).toBeNull();
  });
});

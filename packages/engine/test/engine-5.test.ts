import { describe, expect, it } from "vitest";
import { economyConfig as cfg, type EconomyConfig } from "@lanes/config";
import { hubs, neutralFeeds, PLACE_OF_HUB, PLACE_ROWS } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  applyAction,
  companyAccount,
  createWorld,
  effectiveMpg,
  formCompany,
  Ledger,
  RESERVE_ACCOUNT,
  payClaim,
  bill,
  itemPriceFd,
  itemPriceUsd,
  priceIndex,
  stakeDiscount,
  truckCap,
  weeklyVest,
  askPriceUsd,
  frequencyFee,
  sellLimitShare,
  brokerLicensed,
  creditBand,
  creditPremium,
  creditScore,
  restart,
  startLiquidation,
  contractAccount,
  HOLDER_NPC_FACTOR,
  dailyReceivables,
  HOLDER_POOL,
  seasonAirdrop,
  poolAccount,
  poolDepositorValue,
  quote,
  signPolicy,
  exitAccount,
  revoke,
  launchToken,
  fdPriceUsd,
  EXCHANGE_ACCOUNT,
  runDays,
  tripCost,
  type World,
} from "@lanes/engine";
import { monthlyFuelTax } from "../src/fuelTax.js";
import { stakeAccount } from "../src/staking.js";
import { payTripCosts } from "../src/trips.js";
import { createTruck } from "../src/world.js";
import { businessesOf, payFuel, payLegFuel, roadService, serviceBill, shopAt } from "../src/businesses.js";
import {
  bestOpenSite,
  hasRoom,
  legMile,
  parkForTheNight,
  planNight,
  siteHere,
  sitePriceFd,
  sitesAlong,
} from "../src/sites.js";
import { hubRoute, syncTruck } from "../src/world.js";
import { fuelPrice as fuelPriceNow } from "../src/economics.js";
import { beginLeg } from "../src/trips.js";
import { winterNow } from "../src/safety.js";
import { elevationAt } from "@lanes/data";
import { dispatchProfile, managerBreakdownMult, opsCap, payDispatchers, poolOf as poolStaff } from "../src/labor.js";
import { askingPay as asking } from "../src/world.js";
import type { Company } from "../src/types.js";
import { aroundTheClock, deliveryWait, dockRule, nextOpen, pickupWait, setSlot } from "../src/docks.js";
import { highValueMult, theftRatePerMile, theftRiskAt } from "../src/risk.js";
import { startLoading } from "../src/trips.js";
import { dockWaitCost } from "../src/standingOrders.js";
import { COMMODITY_INDEX } from "@lanes/data";
import { net, calm, NEW_WORKHORSE, fund, carrier, testLoad, smallWorld } from "./engine-kit.js";

describe("real market (0.17.0): freight moves only on AI and player trucks", () => {
  it("never hands a load to an NPC carrier: unfilled loads roll with the ceiling up each round, then the shipper gives up and brokers pay the fall-off", () => {
    // Brokers but no carriers at all: nothing can haul, so every load rolls and then expires.
    const w = createWorld({ cfg: calm, net, feeds: neutralFeeds, seed: 41, keepLedgerEntries: true });
    populate(w, { freeOwnerOperators: 0, fleets: 0, brokers: 4 });
    runDays(w, 8, ruleBotHook);
    expect(w.ledger.entries.some((e) => e.to === "sink:npc_carrier" || e.to === "sink:npc_expediter")).toBe(false);
    expect(w.metrics.days.reduce((s, d) => s + d.expired, 0)).toBeGreaterThan(100);
    expect(w.metrics.days.reduce((s, d) => s + d.cleared, 0)).toBe(0);
    for (const l of w.loads.values()) {
      expect(l.status).toBe("open");
      expect(l.roundsUnfilled).toBeLessThan(cfg.board.giveUpAfterRounds + cfg.leverage.localRounds);
      // An NPC shipper's own load: the ceiling compounds by the rollover step every round it sits.
      if (l.brokerId === null && l.hot === 0 && l.roundsUnfilled > 0) {
        expect(l.ceiling / (l.refRate * cfg.rates.npcCeilingMarkup)).toBeCloseTo((1 + cfg.board.rolloverCeilingStep) ** l.roundsUnfilled, 6);
        expect(l.bookNow).toBeLessThanOrEqual(l.ceiling + 1e-9);
      }
    }
    // Brokers that took contracts and never covered them paid the shipper's fall-off charge.
    const fallOff = w.ledger.entries.filter((e) => e.to === "sink:broker_falloff");
    expect(fallOff.length).toBeGreaterThan(0);
    const brokerAccts = new Set(w.companies.filter((c) => c.role === "broker").map((c) => companyAccount(c.id)));
    expect(fallOff.every((e) => brokerAccts.has(e.from))).toBe(true);
    // No broker is left holding an open load it never had a chance to settle.
    for (const b of w.companies.filter((c) => c.role === "broker")) expect(b.openBrokerLoads).toBeGreaterThanOrEqual(0);
  });

  it("charges idle fuel to a crewed truck that sits, from its first day", () => {
    const w = smallWorld(42, true);
    runDays(w, 3, ruleBotHook);
    const idleFuel = w.ledger.entries.filter((e) => e.to === "sink:idle_fuel");
    expect(idleFuel.length).toBeGreaterThan(0);
    for (const e of idleFuel) expect(e.amount).toBeGreaterThan(0);
    const perTruckDay = cfg.costs.idleFuelGalPerDay * w.metrics.days.at(-1)!.fuelPrice;
    expect(Math.abs(idleFuel.at(-1)!.amount - perTruckDay)).toBeLessThan(perTruckDay * 0.2); // the day's pump price moves a little
  });

  it("holds the AI fleet at its starting size during the token beta, and lets it grow with the token off", () => {
    const run = (enabled: boolean) => {
      const tokenCfg: EconomyConfig = { ...calm, token: { ...calm.token, enabled }, freeEntry: { ...calm.freeEntry, leases: { ...calm.freeEntry.leases, enabled: true } } };
      const w = createWorld({ cfg: tokenCfg, net, feeds: neutralFeeds, seed: 43 });
      populate(w, { freeOwnerOperators: 60, fleets: 20, brokers: 4 });
      const start = w.aiFleetStart;
      expect(start).toBeGreaterThan(60);
      runDays(w, 120, ruleBotHook);
      return { start, end: w.trucks.filter((t) => t.companyId !== 0 && t.status !== "retired").length };
    };
    const beta = run(true);
    expect(beta.end).toBeLessThanOrEqual(beta.start * cfg.token.betaAiFleetCap!);
    const free = run(false);
    expect(free.end).toBeGreaterThan(free.start);
  });
});

describe("circular economy (0.18.0): a capped supply with a reserve", () => {
  const circular = { enabled: true, capFd: 1_000_000, shares: { reserve: 0.6, pool: 0.025, airdrop: 0.023 } };

  it("mints only at genesis: faucets draw on the reserve or their allocation, sinks refill it, burns leave the cap", () => {
    const l = new Ledger(true, circular);
    expect(l.minted()).toBe(1_000_000);
    expect(l.reserve()).toBe(600_000);
    l.post(0, "faucet:npc_shipper", "co:1", 1_000, "load:1");
    expect(l.reserve()).toBe(599_000);
    expect(l.supply()).toBe(1_000);
    l.post(0, "co:1", "sink:fuel", 400, "fuel:1");
    expect(l.reserve()).toBe(599_400);
    l.post(0, "co:1", "sink:buyback", 100, "buyback:1");
    expect(l.burned()).toBe(100);
    l.post(0, "faucet:airdrop", "co:1", 50, "airdrop:1");
    expect(l.balance("alloc:airdrop")).toBe(23_000 - 50);
    expect(l.supply() + l.reserve() + l.allocated() + l.burned()).toBeCloseTo(1_000_000, 6);
    expect(l.totals.get("faucet:npc_shipper")).toBe(100_000); // the tags still count the flows, in cents
    expect(l.entries.map((e) => e.from)).toContain("faucet:npc_shipper");
    l.assertBalanced();
  });

  it("conserves the cap through a populated month, and pays less per mile when the reserve is drained", () => {
    const circ: EconomyConfig = { ...calm, token: { ...calm.token, enabled: true, circular: { ...calm.token.circular, enabled: true } } };
    const run = (drainShare: number) => {
      const w = createWorld({ cfg: circ, net, feeds: neutralFeeds, seed: 44 });
      populate(w, { freeOwnerOperators: 60, fleets: 20, brokers: 4 });
      if (drainShare > 0) w.ledger.post(0, RESERVE_ACCOUNT, "sink:buyback", w.ledger.reserve() * drainShare, "test");
      runDays(w, 30, ruleBotHook);
      const l = w.ledger;
      expect(l.supply() + l.reserve() + l.allocated() + l.burned()).toBeCloseTo(circ.token.circular.capFd, 1);
      expect(l.reserve()).toBeGreaterThan(0);
      return w.metrics.days.slice(-14).reduce((s, d) => s + d.avgClearedRate, 0) / 14;
    };
    const full = run(0);
    const drained = run(0.5);
    expect(drained).toBeLessThan(full * 0.8);
  });
});

describe("staking (0.18.0): the bond behind the licence", () => {
  const staked: EconomyConfig = { ...calm, token: { ...calm.token, staking: { ...calm.token.staking, enabled: true } } };

  it("gates the truck tiers, queues an exit under the global limit, haircuts an instant exit, and is slashed on revocation", () => {
    const w = createWorld({ cfg: staked, net, feeds: neutralFeeds, seed: 45, keepLedgerEntries: true });
    const c = carrier(w);
    fund(w, c.id, 200_000);
    for (let i = 0; i < 5; i++) addTruck(w, c, "owned", "workhorse", "van");
    expect(applyAction(w, c.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false })).toEqual({ ok: false, reason: "the company is at its truck limit" });
    const cashBefore = w.ledger.balance(companyAccount(c.id));
    expect(applyAction(w, c.id, { type: "stake_fd", fd: 20_000 })).toEqual({ ok: true });
    expect(c.stakedFd).toBe(20_000);
    expect(w.ledger.balance(companyAccount(c.id))).toBeCloseTo(cashBefore - 20_000, 2);
    expect(applyAction(w, c.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false })).toEqual({ ok: true });
    // Into the queue: nothing comes back before the wait, then at most the daily limit of all staked FD.
    expect(applyAction(w, c.id, { type: "unstake_fd", fd: 10_000, instant: false })).toEqual({ ok: true });
    expect(c.stakedFd).toBe(10_000);
    const released = () => w.ledger.entries.filter((e) => e.from === exitAccount(c.id) && e.to === companyAccount(c.id)).reduce((s, e) => s + e.amount, 0);
    runDays(w, staked.token.staking.exitDays - 1);
    expect(released()).toBe(0);
    runDays(w, 2);
    expect(released()).toBeGreaterThan(0);
    expect(released()).toBeLessThanOrEqual(20_000 * staked.token.staking.exitLimitPerDay * 2 + 1);
    // Instant: three quarters back, a quarter burned.
    const before = w.ledger.balance(companyAccount(c.id));
    expect(applyAction(w, c.id, { type: "unstake_fd", fd: 4_000, instant: true })).toEqual({ ok: true });
    expect(w.ledger.balance(companyAccount(c.id)) - before).toBeCloseTo(3_000, 2);
    expect(w.ledger.balance("sink:unstake_haircut")).toBeCloseTo(1_000, 2);
    // Revoked: whatever is still staked or exiting is seized.
    const held = c.stakedFd + c.unstaking.reduce((s, e) => s + e.fd, 0);
    expect(held).toBeGreaterThan(0);
    revoke(w, c, "test", 365);
    expect(c.stakedFd).toBe(0);
    expect(c.unstaking).toEqual([]);
    expect(w.ledger.balance("sink:seized")).toBeCloseTo(held, 1);
  });

  it("licenses brokers by their stake: an unstaked broker takes no loads, and the bots start staked", () => {
    const w = createWorld({ cfg: staked, net, feeds: neutralFeeds, seed: 46 });
    populate(w, { freeOwnerOperators: 30, fleets: 5, brokers: 3 });
    const brokers = w.companies.filter((c) => c.role === "broker");
    expect(brokers.every((b) => b.stakedFd === staked.token.staking.roles.broker)).toBe(true);
    const idle = brokers[0]!;
    expect(applyAction(w, idle.id, { type: "unstake_fd", fd: idle.stakedFd, instant: true })).toEqual({ ok: true });
    runDays(w, 5, ruleBotHook);
    expect(idle.openBrokerLoads).toBe(0);
    expect(brokers.slice(1).some((b) => b.openBrokerLoads > 0)).toBe(true);
  });
});

describe("pools (0.18.0): a player-funded insurance pool", () => {
  const pooled: EconomyConfig = { ...calm, token: { ...calm.token, pools: { ...calm.token.pools, enabled: true } } };

  it("writes policies only when capitalised, prices by capital, earns the premiums and pays claims as far as it goes", () => {
    const w = createWorld({ cfg: pooled, net, feeds: neutralFeeds, seed: 47, keepLedgerEntries: true });
    const c = carrier(w);
    fund(w, c.id, 50_000);
    addTruck(w, c, "owned", "workhorse", "van");
    // An empty pool: the NPC backstop writes, at its markup over the plain price.
    const plain = { ...pooled, token: { ...pooled.token, pools: { ...pooled.token.pools, enabled: false } } };
    const base = quote(createWorld({ cfg: plain, net, feeds: neutralFeeds, seed: 47 }), c).annualPerTruck;
    signPolicy(w, c, "rewrite");
    expect(c.insurance.writer).toBe("npc");
    expect(c.insurance.annualPerTruck).toBeCloseTo(base * pooled.token.pools.insurance.backstopMarkup, 2);
    // A depositor capitalises the pool: the next policy is pool-written at no more than the plain price.
    const d = carrier(w, "Depositor");
    fund(w, d.id, 2_000_000);
    expect(applyAction(w, d.id, { type: "deposit_pool", line: "insurance", amountFd: 1_000_000 })).toEqual({ ok: true });
    expect(w.ledger.balance(poolAccount("insurance"))).toBe(1_000_000);
    signPolicy(w, c, "rewrite");
    expect(c.insurance.writer).toBe("pool");
    expect(c.insurance.annualPerTruck).toBeLessThanOrEqual(base + 1e-6);
    expect(c.insuranceStakeFd).toBe(pooled.safety.crash.deductibleFd); // the deductible, locked behind the pool-written policy
    expect(w.ledger.balance(contractAccount(c.id))).toBe(pooled.safety.crash.deductibleFd);
    // Premiums reach the pool, and the exposure is what it has written.
    runDays(w, 7);
    expect(w.pools.insurance.premiumsFd).toBeGreaterThan(0);
    expect(w.ledger.balance(poolAccount("insurance"))).toBeGreaterThan(1_000_000);
    expect(w.pools.insurance.exposureFd).toBeCloseTo(c.insurance.annualPerTruck, 2);
    // A claim comes out of the pool; past its cash the shortfall is recorded.
    const cash = w.ledger.balance(poolAccount("insurance"));
    expect(payClaim(w, "insurance", "sink:liability", 5_000, "claim:test")).toBe(5_000);
    expect(w.ledger.balance(poolAccount("insurance"))).toBeCloseTo(cash - 5_000, 2);
    expect(payClaim(w, "insurance", "sink:liability", cash * 2, "claim:test")).toBeCloseTo(cash - 5_000, 2);
    expect(w.pools.insurance.shortfallFd).toBeCloseTo(cash * 2 - (cash - 5_000), 2);
    expect(w.ledger.balance(poolAccount("insurance"))).toBeCloseTo(0, 2);
  });

  it("pays depositors out through the exit queue, at most the daily share of the pool a day", () => {
    const w = createWorld({ cfg: pooled, net, feeds: neutralFeeds, seed: 48, keepLedgerEntries: true });
    const d = carrier(w, "Depositor");
    fund(w, d.id, 300_000);
    expect(applyAction(w, d.id, { type: "deposit_pool", line: "insurance", amountFd: 200_000 })).toEqual({ ok: true });
    expect(poolDepositorValue(w, "insurance", d.id)).toBeCloseTo(200_000, 2);
    expect(applyAction(w, d.id, { type: "withdraw_pool", line: "insurance", amountFd: 100_000 })).toEqual({ ok: true });
    expect(poolDepositorValue(w, "insurance", d.id)).toBeCloseTo(100_000, 2);
    const paid = () => w.ledger.entries.filter((e) => e.from === poolAccount("insurance") && e.to === companyAccount(d.id)).reduce((s, e) => s + e.amount, 0);
    runDays(w, pooled.token.pools.exitDays - 1);
    expect(paid()).toBe(0);
    runDays(w, 3);
    expect(paid()).toBeGreaterThan(0);
    expect(paid()).toBeLessThanOrEqual(200_000 * pooled.token.pools.exitLimitPerDay * 3 + 1);
  });
});

describe("payment terms, factoring, surety and airdrop seasons (0.18.0)", () => {
  const terms: EconomyConfig = { ...calm, token: { ...calm.token, payment: { ...calm.token.payment, enabled: true }, pools: { ...calm.token.pools, enabled: true } } };

  it("pays freight net-30: carriers hold receivables and collect on the due day; on quick pay nothing waits", () => {
    const w = createWorld({ cfg: terms, net, feeds: neutralFeeds, seed: 49, keepLedgerEntries: true });
    populate(w, { freeOwnerOperators: 40, fleets: 10, brokers: 3 });
    runDays(w, 10, ruleBotHook);
    expect(w.receivables.length).toBeGreaterThan(0);
    const collected = () => w.ledger.entries.filter((e) => e.ref.startsWith("receivable:")).length;
    expect(collected()).toBe(0);
    runDays(w, terms.token.payment.termsDays, ruleBotHook);
    expect(collected()).toBeGreaterThan(0);
    for (const c of w.companies) c.payTerms = "quick";
    const day = w.metrics.days.length;
    runDays(w, 5);
    expect(w.receivables.filter((r) => r.dueDay > day + terms.token.payment.termsDays && r.holder === r.payeeId)).toHaveLength(0); // only the lessor's paper on leased trucks
    w.ledger.assertBalanced();
  });

  it("factors an invoice through the pool when it is capitalised, at the discount, and the pool collects at due", () => {
    const w = createWorld({ cfg: terms, net, feeds: neutralFeeds, seed: 50, keepLedgerEntries: true });
    const d = carrier(w, "Depositor");
    fund(w, d.id, 3_000_000);
    expect(applyAction(w, d.id, { type: "deposit_pool", line: "factoring", amountFd: 2_000_000 })).toEqual({ ok: true });
    const c = carrier(w, "Factoring carrier");
    expect(applyAction(w, c.id, { type: "set_pay_terms", terms: "factor" })).toEqual({ ok: false, reason: "not enough FD for the contract's stake" });
    fund(w, c.id, 20_000);
    expect(applyAction(w, c.id, { type: "set_pay_terms", terms: "factor" })).toEqual({ ok: true });
    expect(c.factoring).toEqual({ until: terms.token.payment.factoring.termDays, stakeFd: terms.token.payment.factoring.stakePerTruckFd });
    expect(w.ledger.balance(contractAccount(c.id))).toBe(terms.token.payment.factoring.stakePerTruckFd);
    const cashBefore = w.ledger.balance(companyAccount(c.id));
    bill(w, { payer: 0, faucet: "faucet:npc_shipper", payee: c, amountFd: 10_000, ref: "load:test" });
    const advance = 10_000 * (1 - terms.token.payment.factoring.discountNpc); // a fresh pool against no exposure: markup 1
    expect(w.ledger.balance(companyAccount(c.id)) - cashBefore).toBeCloseTo(advance, 2);
    expect(w.receivables).toHaveLength(1);
    expect(w.receivables[0]!.holder).toBe(HOLDER_POOL);
    expect(w.pools.factoring.exposureFd).toBe(10_000);
    const poolBefore = w.ledger.balance(poolAccount("factoring"));
    runDays(w, terms.token.payment.termsDays + 1);
    expect(w.receivables).toHaveLength(0);
    expect(w.ledger.balance(poolAccount("factoring")) - poolBefore).toBeCloseTo(10_000, 2);
    expect(w.pools.factoring.premiumsFd).toBeCloseTo(10_000 - advance, 2);
    expect(w.pools.factoring.exposureFd).toBe(0);
  });

  it("the surety pool covers a broker's carrier when the broker is wound up unpaid, up to the bond", () => {
    const w = createWorld({ cfg: terms, net, feeds: neutralFeeds, seed: 51, keepLedgerEntries: true });
    const d = carrier(w, "Depositor");
    fund(w, d.id, 500_000);
    expect(applyAction(w, d.id, { type: "deposit_pool", line: "surety", amountFd: 300_000 })).toEqual({ ok: true });
    const b = formCompany(w, { name: "Broker", role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false });
    b.suretyWriter = "pool";
    const c = carrier(w);
    const owed = 100_000;
    w.receivables.push({ id: w.nextReceivableId++, payer: b.id, payeeId: c.id, amountFd: owed, dueDay: 0, holder: c.id });
    b.liquidatingSince = 0;
    const before = w.ledger.balance(companyAccount(c.id));
    dailyReceivables(w);
    const bond = terms.token.staking.roles.broker;
    expect(w.ledger.balance(companyAccount(c.id)) - before).toBeCloseTo(Math.min(owed, bond), 2);
    expect(w.pools.surety.claimsFd).toBeCloseTo(Math.min(owed, bond), 2);
    expect(w.receivables).toHaveLength(0);
  });

  it("pays a later airdrop season by that season's Miles and profit, scaled by the price against launch", () => {
    const tk2: EconomyConfig = { ...calm, token: { ...calm.token, enabled: true } };
    const w = createWorld({ cfg: tk2, net, feeds: neutralFeeds, seed: 52, keepLedgerEntries: true });
    const a = carrier(w, "A");
    const b = carrier(w, "B");
    fund(w, a.id, 100_000);
    a.milesTotal = 3_000;
    b.milesTotal = 1_000;
    launchToken(w);
    // The launch vests are over; in the season that follows only A hauls and earns, and the price runs at half of launch.
    a.airdrop!.weeksLeft = 0;
    b.airdrop!.weeksLeft = 0;
    a.milesTotal += 5_000;
    a.operating.revenueFd += 50_000;
    for (let i = 0; i < 10; i++) w.token.priceHistory.push(w.token.launchPriceUsd / 2);
    const hist = w.token.priceHistory.slice(-tk2.time.daysPerSeason);
    const scale = Math.min(1, hist.reduce((s, p) => s + p, 0) / hist.length / w.token.launchPriceUsd);
    const minted = w.token.airdrop.mintedFd;
    seasonAirdrop(w);
    const pot = tk2.token.airdrop.laterSeasons[0]! * scale;
    expect(scale).toBeLessThan(1);
    expect(a.airdrop!.totalFd).toBeCloseTo(Math.min(pot * tk2.token.airdrop.capShare, pot), 2); // the whole season was A's, capped
    expect(a.airdrop!.weeksLeft).toBe(tk2.token.airdrop.unlockWeeks);
    expect(b.airdrop!.weeksLeft).toBe(0);
    expect(w.token.airdrop.mintedFd - minted).toBeCloseTo(a.airdrop!.totalFd * tk2.token.airdrop.atLaunch, 2);
    expect(w.token.airdrop.seasonsPaid).toBe(1);
    w.ledger.assertBalanced();
  });
});

describe("contracts (0.18.0): the factoring term, its stake, and the lessor's same-day pay", () => {
  const terms: EconomyConfig = { ...calm, token: { ...calm.token, payment: { ...calm.token.payment, enabled: true }, pools: { ...calm.token.pools, enabled: true } } };

  it("forfeits the stake to the pool on an early exit, and returns it at term", () => {
    const w = createWorld({ cfg: terms, net, feeds: neutralFeeds, seed: 53, keepLedgerEntries: true });
    const c = carrier(w);
    fund(w, c.id, 40_000);
    expect(applyAction(w, c.id, { type: "set_pay_terms", terms: "factor" })).toEqual({ ok: true });
    const stake = c.factoring!.stakeFd;
    const poolBefore = w.ledger.balance(poolAccount("factoring"));
    expect(applyAction(w, c.id, { type: "set_pay_terms", terms: "net" })).toEqual({ ok: true });
    expect(c.factoring).toBeNull();
    expect(w.ledger.balance(poolAccount("factoring")) - poolBefore).toBeCloseTo(stake, 2);
    expect(w.ledger.balance(contractAccount(c.id))).toBe(0);
    // Signed again and left to run: at term, still wanting it, the contract renews; wanting out, the stake comes home.
    expect(applyAction(w, c.id, { type: "set_pay_terms", terms: "factor" })).toEqual({ ok: true });
    const stake2 = c.factoring!.stakeFd;
    c.payTerms = "net"; // the wish to leave at term, without an early exit
    runDays(w, terms.token.payment.factoring.termDays + 1);
    expect(c.factoring).toBeNull();
    const returned = w.ledger.entries.filter((e) => e.from === contractAccount(c.id) && e.to === companyAccount(c.id)).reduce((s, e) => s + e.amount, 0);
    expect(returned).toBeCloseTo(stake2, 2);
    expect(w.ledger.balance(contractAccount(c.id))).toBe(0);
  });

  it("the lessor pays its leased trucks on delivery and takes the paper, so the free path holds no receivables", () => {
    const w = createWorld({ cfg: terms, net, feeds: neutralFeeds, seed: 54, keepLedgerEntries: true });
    populate(w, { freeOwnerOperators: 40, fleets: 5, brokers: 2 });
    runDays(w, 12, ruleBotHook);
    const lessorPaid = w.ledger.entries.filter((e) => e.from === "faucet:npc_lessor");
    expect(lessorPaid.length).toBeGreaterThan(0);
    const leasedIds = new Set(w.trucks.filter((t) => t.lease === "npc").map((t) => t.companyId));
    expect(w.receivables.filter((r) => leasedIds.has(r.payeeId) && r.holder === r.payeeId)).toHaveLength(0);
    expect(w.receivables.some((r) => leasedIds.has(r.payeeId) && r.holder === HOLDER_NPC_FACTOR)).toBe(true);
    w.ledger.assertBalanced();
  });
});

describe("credit (0.18.0): a score from the ledger, and a broker's licence that lapses with its stake", () => {
  const staked: EconomyConfig = { ...calm, token: { ...calm.token, staking: { ...calm.token.staking, enabled: true }, payment: { ...calm.token.payment, enabled: true } } };

  it("scores a new licence as middling, lowers it for bankruptcies, claims and paying from an overdraft, and prices the premium", () => {
    const w = createWorld({ cfg: staked, net, feeds: neutralFeeds, seed: 55 });
    const b = formCompany(w, { name: "Broker", role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false });
    const k = staked.token.credit;
    expect(creditScore(w, b)).toBeCloseTo(k.base + k.recordPoints * k.newRecord, 6);
    expect(creditBand(creditScore(w, b))).toBe("C");
    expect(creditPremium(w, 60)).toBeCloseTo(k.premiumMax * ((k.strongScore - 60) / k.strongScore), 6);
    expect(creditPremium(w, 90)).toBe(0);
    b.bankruptcies = 2;
    b.credit = { onTimeFd: 2_000, lateFd: 8_000 };
    w.round++; // the score is cached per round
    expect(creditScore(w, b)).toBeCloseTo(k.base + k.recordPoints * 0.2 - 2 * k.bankruptcyPoints, 6);
    expect(creditBand(creditScore(w, b))).toBe("E");
  });

  it("drops a bankrupt broker's licence: no stake, no loads, until it posts the stake again", () => {
    const w = createWorld({ cfg: staked, net, feeds: neutralFeeds, seed: 56, keepLedgerEntries: true });
    const b = formCompany(w, { name: "Broker", role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false });
    fund(w, b.id, 100_000);
    expect(applyAction(w, b.id, { type: "stake_fd", fd: staked.token.staking.roles.broker })).toEqual({ ok: true });
    expect(brokerLicensed(w, b)).toBe(true);
    startLiquidation(w, b);
    restart(w, b);
    expect(b.stakedFd).toBe(0);
    expect(brokerLicensed(w, b)).toBe(false);
    expect(w.ledger.entries.filter((e) => e.ref === `grant:stake:${b.id}`)).toHaveLength(0); // nothing granted
    fund(w, b.id, 80_000);
    expect(applyAction(w, b.id, { type: "stake_fd", fd: staked.token.staking.roles.broker })).toEqual({ ok: true });
    expect(brokerLicensed(w, b)).toBe(true);
  });
});

describe("launch without capital (0.18.0): the treasury's one-sided range", () => {
  it("opens with FD alone at the floor: buys pay the floor and fund the bid side, a sale before any buy is refused, later sales clear at the pool's price", () => {
    const unseeded: EconomyConfig = { ...calm, seasonClose: { ...calm.seasonClose, enabled: false }, token: { ...calm.token, enabled: true, launch: { ...calm.token.launch, seedUsd: 0 } } };
    const w = createWorld({ cfg: unseeded, net, feeds: neutralFeeds, seed: 57, keepLedgerEntries: true });
    const a = carrier(w, "A");
    fund(w, a.id, 100_000);
    a.milesTotal = 1_000;
    launchToken(w);
    const k = unseeded.token.launch;
    expect(w.ledger.balance(EXCHANGE_ACCOUNT)).toBe(k.liquidityFd);
    expect(w.token.poolUsd).toBe(0);
    expect(fdPriceUsd(w)).toBe(0);
    expect(askPriceUsd(w)).toBe(k.priceUsd);
    expect(applyAction(w, a.id, { type: "sell_fd", fd: 100 })).toEqual({ ok: false, reason: "the market can't pay even a cent for that" });
    a.usd.wallet = 1_000;
    const before = w.ledger.balance(companyAccount(a.id));
    expect(applyAction(w, a.id, { type: "buy_fd", usd: 1_000 })).toEqual({ ok: true });
    const bought = w.ledger.balance(companyAccount(a.id)) - before;
    expect(bought).toBeCloseTo((1_000 * (1 - unseeded.token.exchange.buyFeePct)) / k.priceUsd, 2);
    expect(w.token.poolUsd).toBeCloseTo(1_000 * (1 - unseeded.token.exchange.buyFeePct), 6);
    // The bid side exists now: a small sale clears against it at the pool's own (lower) price.
    expect(applyAction(w, a.id, { type: "sell_fd", fd: 1_000 })).toEqual({ ok: true });
    expect(a.usd.out).toBeGreaterThan(0);
    expect(a.usd.out).toBeLessThan(1_000 * k.priceUsd);
    w.ledger.assertBalanced();
  });
});

describe("the catalogue (0.18.0, FD only): yards, upgrades, the farming-season dollar window, discounts and the vest", () => {
  const shop: EconomyConfig = { ...calm, token: { ...calm.token, enabled: true, staking: { ...calm.token.staking, enabled: true }, catalogue: { ...calm.token.catalogue, enabled: true } } };

  it("needs a yard past five trucks: an FD yard splits its price burn / treasury / reserve and locks the bond; a dollar yard in the season is held for the pool", () => {
    const w = createWorld({ cfg: shop, net, feeds: neutralFeeds, seed: 58, keepLedgerEntries: true });
    const c = carrier(w);
    fund(w, c.id, 400_000);
    expect(applyAction(w, c.id, { type: "stake_fd", fd: 100_000 })).toEqual({ ok: true }); // the 30-truck tier
    for (let i = 0; i < 5; i++) addTruck(w, c, "owned", "workhorse", "van");
    expect(truckCap(w, c)).toBe(shop.token.catalogue.trucksWithoutYard);
    expect(applyAction(w, c.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false })).toEqual({ ok: false, reason: "the company is at its truck limit" });
    expect(priceIndex(w)).toBe(1); // no market yet
    const price = itemPriceFd(w, "yardSmall");
    const spec = shop.token.catalogue.items.yardSmall;
    const cash = w.ledger.balance(companyAccount(c.id));
    expect(applyAction(w, c.id, { type: "buy_item", item: "yardSmall", pay: "fd" })).toEqual({ ok: true });
    expect(c.yard).toBe("small");
    expect(cash - w.ledger.balance(companyAccount(c.id))).toBeCloseTo(price + spec.bondFd, 2);
    expect(w.ledger.balance("sink:asset_burn")).toBeCloseTo(price * shop.token.catalogue.split.burn, 2);
    expect(w.ledger.balance("alloc:treasury")).toBeCloseTo(price * shop.token.catalogue.split.treasury, 2);
    expect(w.ledger.balance("sink:asset_reserve")).toBeCloseTo(price * shop.token.catalogue.split.reserve, 2);
    expect(c.yardBondFd).toBe(spec.bondFd);
    expect(truckCap(w, c)).toBe(spec.trucks);
    expect(applyAction(w, c.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false })).toEqual({ ok: true });
    // The season's dollar window: a large yard for dollars, the bond still in FD, every dollar held for the launch pool.
    c.usd.wallet = 10_000;
    const usd = itemPriceUsd(w, "yardLarge");
    expect(applyAction(w, c.id, { type: "buy_item", item: "yardLarge", pay: "usd" })).toEqual({ ok: false, reason: "that's over this season's dollar cap" });
    const roomy: EconomyConfig = { ...shop, token: { ...shop.token, catalogue: { ...shop.token.catalogue, usdWindow: { ...shop.token.catalogue.usdWindow, capUsdPerMc: 10_000 } } } };
    w.cfg = roomy;
    expect(applyAction(w, c.id, { type: "buy_item", item: "yardLarge", pay: "usd" })).toEqual({ ok: true });
    expect(c.yard).toBe("large");
    expect(w.token.treasury.seedEscrowUsd).toBeCloseTo(usd, 6);
    expect(c.yardBondFd).toBe(shop.token.catalogue.items.yardLarge.bondFd);
    w.ledger.assertBalanced();
  });

  it("fits upgrades that cut costs, and locked FD earns its discount", () => {
    const w = createWorld({ cfg: shop, net, feeds: neutralFeeds, seed: 59, keepLedgerEntries: true });
    const c = carrier(w);
    fund(w, c.id, 300_000);
    const t = addTruck(w, c, "owned", "workhorse", "van");
    expect(applyAction(w, c.id, { type: "buy_item", item: "apu", pay: "fd", truckId: t.id })).toEqual({ ok: true });
    expect(t.mods.apu).toBe(true);
    expect(applyAction(w, c.id, { type: "buy_item", item: "apu", pay: "fd", truckId: t.id })).toEqual({ ok: false, reason: "already fitted" });
    expect(stakeDiscount(w, c)).toBe(0);
    expect(applyAction(w, c.id, { type: "stake_fd", fd: 100_000 })).toEqual({ ok: true });
    expect(stakeDiscount(w, c)).toBe(0.1);
    runDays(w, 2);
    const idle = w.ledger.entries.filter((e) => e.to === "sink:idle_fuel" && e.from === companyAccount(c.id));
    expect(idle.length).toBeGreaterThan(0);
    const full = shop.costs.idleFuelGalPerDay * w.metrics.days.at(-1)!.fuelPrice;
    expect(idle.at(-1)!.amount).toBeCloseTo(full * 0.5 * 0.9, 0); // an APU halves it, the stake takes 10% off
  });

  it("vests the developer's FD into the pool after the cliff, never below the floor, and the dollars are revenue", () => {
    const capped: EconomyConfig = { ...calm, seasonClose: { ...calm.seasonClose, enabled: false }, token: { ...calm.token, enabled: true, circular: { ...calm.token.circular, enabled: true } } };
    const w = createWorld({ cfg: capped, net, feeds: neutralFeeds, seed: 60 });
    const a = carrier(w, "A");
    fund(w, a.id, 50_000);
    a.milesTotal = 1_000;
    launchToken(w);
    const held = w.ledger.balance("alloc:treasury");
    expect(held).toBeGreaterThan(0);
    weeklyVest(w); // inside the cliff: nothing
    expect(w.token.treasury.vestedFd).toBe(0);
    w.token.launchDay = -capped.token.treasury.vest.cliffWeeks * 7 - 1;
    for (let i = 0; i < 7; i++) w.token.priceHistory.push(w.token.launchPriceUsd / 2);
    weeklyVest(w); // below the floor: nothing
    expect(w.token.treasury.vestedFd).toBe(0);
    for (let i = 0; i < 7; i++) w.token.priceHistory.push(w.token.launchPriceUsd * 2);
    // The pool sits exactly at the launch price: a sale would push it through, so nothing sells.
    weeklyVest(w);
    expect(w.token.treasury.vestedFd).toBe(0);
    // Buyers lift the pool to four times the launch price: the week's share sells, as much of it as
    // leaves the price at or above the launch price after the sale.
    w.token.poolUsd *= 4;
    const poolUsd = w.token.poolUsd;
    const poolFd = w.ledger.balance(EXCHANGE_ACCOUNT);
    const room = Math.sqrt((poolUsd * poolFd) / w.token.launchPriceUsd) - poolFd;
    weeklyVest(w);
    expect(w.token.treasury.vestedFd).toBeCloseTo(Math.min(held * capped.token.treasury.vest.perWeekShare, room), 2);
    expect(w.token.treasury.devUsd).toBeGreaterThan(0);
    expect(w.token.poolUsd).toBeCloseTo(poolUsd - w.token.treasury.devUsd, 6);
    expect(fdPriceUsd(w)).toBeGreaterThanOrEqual(w.token.launchPriceUsd * (1 - 1e-6));
    // A pool barely above the launch price sells only what keeps it there.
    w.token.poolUsd = w.ledger.balance(EXCHANGE_ACCOUNT) * w.token.launchPriceUsd * 1.0001;
    const before = w.token.treasury.vestedFd;
    weeklyVest(w);
    expect(w.token.treasury.vestedFd - before).toBeLessThan(held * capped.token.treasury.vest.perWeekShare * 0.01);
    expect(fdPriceUsd(w)).toBeGreaterThanOrEqual(w.token.launchPriceUsd * (1 - 1e-6));
    w.ledger.assertBalanced();
  });

  it("without the price floor (Jeff, 2026-11-01) the vest is a clock: the week's share sells below the launch price too", () => {
    const clock: EconomyConfig = { ...calm, seasonClose: { ...calm.seasonClose, enabled: false }, token: { ...calm.token, enabled: true, circular: { ...calm.token.circular, enabled: true }, treasury: { ...calm.token.treasury, vest: { ...calm.token.treasury.vest, priceFloor: false } } } };
    const w = createWorld({ cfg: clock, net, feeds: neutralFeeds, seed: 68 });
    const a = carrier(w, "A");
    fund(w, a.id, 50_000);
    a.milesTotal = 1_000;
    launchToken(w);
    const held = w.ledger.balance("alloc:treasury");
    weeklyVest(w); // inside the cliff: nothing
    expect(w.token.treasury.vestedFd).toBe(0);
    w.token.launchDay = -clock.token.treasury.vest.cliffWeeks * 7 - 1;
    for (let i = 0; i < 7; i++) w.token.priceHistory.push(w.token.launchPriceUsd / 2);
    weeklyVest(w); // below launch, and the sale takes the price lower still: it sells all the same
    expect(w.token.treasury.vestedFd).toBeCloseTo(held * clock.token.treasury.vest.perWeekShare, 2);
    expect(fdPriceUsd(w)).toBeLessThan(w.token.launchPriceUsd);
    expect(w.token.treasury.devUsd).toBeGreaterThan(0);
    w.ledger.assertBalanced();
  });
});

describe("the fuel tax and the lean launch (0.18.0)", () => {
  it("taxes every gallon burned in the month at the close, on the road and idling, and resets the meter", () => {
    const taxed: EconomyConfig = { ...calm, costs: { ...calm.costs, fuelTax: { enabled: true, perGal: 0.5 } } };
    const w = createWorld({ cfg: taxed, net, feeds: neutralFeeds, seed: 61 });
    const a = carrier(w, "A");
    fund(w, a.id, 50_000);
    const t = createTruck(w, a, "owned", "workhorse", "van");
    t.loadedMi = 650;
    payTripCosts(w, t, "test");
    expect(a.fuelGalMonth).toBeGreaterThan(0);
    expect(a.fuelGalMonth).toBeCloseTo(650 / effectiveMpg(taxed, t), 6);
    const gal = a.fuelGalMonth;
    const before = w.ledger.balance(companyAccount(a.id));
    monthlyFuelTax(w);
    expect(Math.abs(before - w.ledger.balance(companyAccount(a.id)) - gal * 0.5)).toBeLessThan(0.01); // the ledger keeps cents
    expect(a.fuelGalMonth).toBe(0);
    // Off, the meter still resets and nothing is charged.
    const off = createWorld({ cfg: calm, net, feeds: neutralFeeds, seed: 62 });
    const b = carrier(off, "B");
    fund(off, b.id, 1_000);
    b.fuelGalMonth = 100;
    const b0 = off.ledger.balance(companyAccount(b.id));
    monthlyFuelTax(off);
    expect(off.ledger.balance(companyAccount(b.id))).toBe(b0);
    expect(b.fuelGalMonth).toBe(0);
    w.ledger.assertBalanced();
  });

  it("burns stakes and contract stakes at launch like wallets, so every position after launch is re-posted in real FD", () => {
    const capped: EconomyConfig = { ...calm, seasonClose: { ...calm.seasonClose, enabled: false }, token: { ...calm.token, enabled: true, circular: { ...calm.token.circular, enabled: true }, staking: { ...calm.token.staking, enabled: true } } };
    const w = createWorld({ cfg: capped, net, feeds: neutralFeeds, seed: 63 });
    const a = carrier(w, "A");
    fund(w, a.id, 200_000);
    a.milesTotal = 1_000;
    const stake = capped.token.staking.truckTiers[1]![1];
    expect(applyAction(w, a.id, { type: "stake_fd", fd: stake }).ok).toBe(true);
    expect(w.ledger.balance(stakeAccount(a.id))).toBeCloseTo(stake, 2);
    launchToken(w);
    expect(w.ledger.balance(stakeAccount(a.id))).toBe(0);
    expect(a.stakedFd).toBe(0);
    expect(w.token.launch!.resetBurnedFd).toBeGreaterThanOrEqual(stake);
    // The float the dollars must support is what survived: working capital and the day-one airdrop, no stake.
    expect(w.token.launch!.floatFd).toBeCloseTo(w.ledger.balance(companyAccount(a.id)), 2);
    w.ledger.assertBalanced();
  });
});

describe("the big sinks (0.18.0): sales tax, player businesses, the maintenance market, managers", () => {
  const sinks: EconomyConfig = {
    ...calm,
    costs: { ...calm.costs, salesTax: { enabled: true, pct: 0.05 } },
    businesses: { ...calm.businesses, enabled: true },
    labor: { ...calm.labor, managers: { ...calm.labor.managers, enabled: true } },
  };
  const hubIdOf = (w: World, c: Company) => w.net.hubs[c.homeHub]!.id;
  /** A truck of `c` partway along the road from hub a to hub b, at `mile`. */
  function onLeg(w: World, c: Company, a: number, b: number, mile: number) {
    const t = createTruck(w, c, "owned", "workhorse", "van");
    const r = hubRoute(w, a, b)!;
    t.status = "loaded";
    t.hub = a;
    t.targetHub = b;
    t.place = PLACE_OF_HUB[a]!;
    t.targetPlace = PLACE_OF_HUB[b]!;
    t.legMiles = r.miles;
    t.remainingMi = r.miles - mile;
    t.shiftStartT = 1_000;
    const driver = w.staffByCompany.get(c.id)!.find((s) => s.owner)!;
    t.driverId = driver.id;
    driver.truckId = t.id;
    return { t, r };
  }
  /** A hub pair whose road passes the site, with the site's mile along it; `far` picks a road that passes no site at all. */
  function roadPast(w: World, siteId: number | null, minMile = 0, minLen = 0) {
    const n = w.net.hubs.length;
    for (let a = 0; a < n; a++)
      for (let b = 0; b < n; b++) {
        const r = a === b ? null : hubRoute(w, a, b);
        if (!r || r.miles < minLen) continue;
        const along = sitesAlong(w, r);
        if (siteId === null) {
          if (along.length === 0) return { a, b, mile: r.miles / 2, r };
          continue;
        }
        const hit = along.find((s) => s.site === siteId);
        if (hit && hit.mile >= minMile && r.miles - hit.mile >= minMile) return { a, b, mile: hit.mile, r };
      }
    throw new Error("no road fits");
  }

  it("lays truck-stop sites along the interstates, the busiest open first, priced by traffic", () => {
    const w = createWorld({ cfg: sinks, net, feeds: neutralFeeds, seed: 74 });
    expect(w.sites.length).toBeGreaterThan(sinks.businesses.sites.openAtStart);
    expect(w.sites.filter((s) => s.open)).toHaveLength(sinks.businesses.sites.openAtStart);
    expect(w.sites.every((s) => w.net.roads.edges[s.edge]!.cls === 0)).toBe(true);
    const best = bestOpenSite(w)!;
    expect(best.traffic).toBeGreaterThan(0);
    expect(w.sites.filter((s) => s.open).every((s) => s.traffic <= best.traffic)).toBe(true);
    const [lo, hi] = sinks.businesses.sites.priceRange;
    for (const s of w.sites.filter((x) => x.open)) {
      expect(sitePriceFd(w, s)).toBeGreaterThanOrEqual(sinks.businesses.kinds.truckStop.priceFd * lo - 1e-6);
      expect(sitePriceFd(w, s)).toBeLessThanOrEqual(sinks.businesses.kinds.truckStop.priceFd * hi + 1e-6);
    }
    // A road's sites come back in order of the mile they sit at.
    const r = hubRoute(w, 0, 1)!;
    const along = sitesAlong(w, r);
    for (let i = 1; i < along.length; i++) expect(along[i]!.mile).toBeGreaterThanOrEqual(along[i - 1]!.mile);
  });

  it("charges the sales tax on a purchase and on a used truck, and never on freight", () => {
    const cat: EconomyConfig = { ...sinks, token: { ...sinks.token, catalogue: { ...sinks.token.catalogue, enabled: true } } };
    const w = createWorld({ cfg: cat, net, feeds: neutralFeeds, seed: 70, keepLedgerEntries: true });
    const a = carrier(w, "A");
    fund(w, a.id, 200_000);
    const price = itemPriceFd(w, "yardSmall");
    const before = w.ledger.balance(companyAccount(a.id));
    expect(applyAction(w, a.id, { type: "buy_item", item: "yardSmall", pay: "fd" })).toEqual({ ok: true });
    const bond = cat.token.catalogue.items.yardSmall.bondFd;
    expect(before - w.ledger.balance(companyAccount(a.id))).toBeCloseTo(price + bond + price * 0.05, 2);
    expect(w.ledger.entries.filter((e) => e.to === "sink:sales_tax").reduce((s, e) => s + e.amount, 0)).toBeCloseTo(price * 0.05, 2);
    w.ledger.assertBalanced();
  });

  it("sells a shop at a hub for FD plus a bond, lets it price the hub's repairs under the NPC shop, and pays the owner the margin over parts", () => {
    const w = createWorld({ cfg: sinks, net, feeds: neutralFeeds, seed: 71, keepLedgerEntries: true });
    const owner = carrier(w, "Owner");
    const cust = carrier(w, "Customer");
    owner.homeHub = cust.homeHub;
    fund(w, owner.id, 300_000);
    fund(w, cust.id, 50_000);
    const spec = sinks.businesses.kinds.shop;
    const hubId = hubIdOf(w, owner);
    const before = w.ledger.balance(companyAccount(owner.id));
    expect(applyAction(w, owner.id, { type: "buy_business", kind: "shop", hubId })).toEqual({ ok: true });
    expect(before - w.ledger.balance(companyAccount(owner.id))).toBeCloseTo(spec.priceFd + spec.bondFd + spec.priceFd * 0.05, 2);
    expect(w.ledger.balance(contractAccount(owner.id))).toBeCloseTo(spec.bondFd, 2);
    const shop = businessesOf(w, owner.id)[0]!;
    expect(applyAction(w, owner.id, { type: "set_shop_markup", businessId: shop.id, markup: 0.9 })).toEqual({ ok: true });
    expect(shopAt(w, owner.homeHub, cust.id)).toBe(shop);
    expect(applyAction(w, owner.id, { type: "buy_business", kind: "shop", hubId })).toEqual({ ok: true });
    expect(applyAction(w, owner.id, { type: "buy_business", kind: "shop", hubId }).ok).toBe(false);
    const list = 1_000;
    const parts = list * spec.partsShare;
    const o0 = w.ledger.balance(companyAccount(owner.id));
    const c0 = w.ledger.balance(companyAccount(cust.id));
    expect(serviceBill(w, cust, cust.homeHub, list, "repairs", "test")).toBeCloseTo(900 * 1.05, 6);
    expect(c0 - w.ledger.balance(companyAccount(cust.id))).toBeCloseTo(900 * 1.05, 2);
    expect(w.ledger.balance(companyAccount(owner.id)) - o0).toBeCloseTo(900 - parts, 2);
    expect(w.ledger.entries.filter((e) => e.to === "sink:parts").reduce((s, e) => s + e.amount, 0)).toBeCloseTo(parts, 2);
    const o1 = w.ledger.balance(companyAccount(owner.id));
    expect(serviceBill(w, owner, owner.homeHub, list, "maintenance", "test")).toBeCloseTo(parts * 1.05, 6);
    expect(o1 - w.ledger.balance(companyAccount(owner.id))).toBeCloseTo(parts * 1.05, 2);
    startLiquidation(w, owner);
    expect(businessesOf(w, owner.id)).toHaveLength(0);
    expect(w.ledger.balance(contractAccount(owner.id))).toBeCloseTo(0, 2);
    expect(shopAt(w, cust.homeHub, cust.id)).toBeNull();
    w.ledger.assertBalanced();
  });

  it("gives a hub fuel station its margin, and a truck stop at a site its nightly fee for a quarter of the idling, its fuel blocks and its road-service work", () => {
    const w0 = createWorld({ cfg: sinks, net, feeds: neutralFeeds, seed: 72 });
    const site0 = bestOpenSite(w0)!;
    const road = roadPast(w0, site0.id, 120, 0);
    // The same world again, with the fuel block set to the site's mile, so the leg's second block fuels there.
    const blocked: EconomyConfig = { ...sinks, businesses: { ...sinks.businesses, fuelRule: { ...sinks.businesses.fuelRule, blockMi: Math.floor(road.mile) } } };
    const w = createWorld({ cfg: blocked, net, feeds: neutralFeeds, seed: 72, keepLedgerEntries: true });
    const owner = carrier(w, "Owner");
    const cust = carrier(w, "Customer");
    owner.homeHub = cust.homeHub;
    fund(w, owner.id, 2_000_000);
    fund(w, cust.id, 200_000);
    const hubId = hubIdOf(w, owner);
    expect(applyAction(w, owner.id, { type: "buy_business", kind: "fuelStation", hubId })).toEqual({ ok: true });
    const o0 = w.ledger.balance(companyAccount(owner.id));
    payFuel(w, cust, cust.homeHub, 1_000, "test");
    expect(w.ledger.balance(companyAccount(owner.id)) - o0).toBeCloseTo(1_000 * sinks.businesses.kinds.fuelStation.marginPct, 2);
    expect(w.ledger.entries.filter((e) => e.to === "sink:fuel").reduce((s, e) => s + e.amount, 0)).toBeCloseTo(1_000 * (1 - sinks.businesses.kinds.fuelStation.marginPct), 2);

    // The truck stop at the busiest site, priced by traffic, bonded.
    const site = bestOpenSite(w)!;
    expect(site.id).toBe(site0.id);
    const price = sitePriceFd(w, site);
    const k = sinks.businesses.kinds.truckStop;
    const o1 = w.ledger.balance(companyAccount(owner.id));
    expect(applyAction(w, owner.id, { type: "buy_business", kind: "truckStop", siteId: site.id })).toEqual({ ok: true });
    expect(o1 - w.ledger.balance(companyAccount(owner.id))).toBeCloseTo(price + k.bondFd + price * 0.05, 2);
    expect(site.businessId).toBeGreaterThan(0);
    expect(applyAction(w, cust.id, { type: "buy_business", kind: "truckStop", siteId: site.id }).ok).toBe(false);
    const stop = businessesOf(w, owner.id).find((b) => b.kind === "truckStop")!;
    expect(applyAction(w, owner.id, { type: "set_shop_markup", businessId: stop.id, markup: 1.2 })).toEqual({ ok: true });

    // A customer's truck sleeping at the site: a space taken, a quarter of the idling, and the nightly price (taxed) to the owner.
    const { t, r } = onLeg(w, cust, road.a, road.b, road.mile);
    expect(legMile(t)).toBeCloseTo(road.mile, 6);
    expect(siteHere(w, r, road.mile)).toBe(site);
    const o2 = w.ledger.balance(companyAccount(owner.id));
    const idleBefore = w.ledger.entries.filter((e) => e.to === "sink:idle_fuel").reduce((s, e) => s + e.amount, 0);
    parkForTheNight(w, t, site);
    parkForTheNight(w, t, site); // the same shift: charged once
    expect(site.parked).toBe(1);
    expect(t.restSite).toBe(site.id);
    expect(w.ledger.balance(companyAccount(owner.id)) - o2).toBeCloseTo(stop.parkingFd, 2);
    expect(stop.parkingFd).toBe(sinks.businesses.parking.defaultPriceFd);
    const idle = w.ledger.entries.filter((e) => e.to === "sink:idle_fuel").reduce((s, e) => s + e.amount, 0) - idleBefore;
    expect(idle).toBeCloseTo(sinks.costs.idleFuelGalPerDay * k.idleFuelMult * fuelPriceNow(w), 1);

    // Road service: the truck stop's shop comes out (no drive: the truck sits at its mile), at its markup plus the call-out fee.
    const rs = sinks.businesses.roadService;
    const o3 = w.ledger.balance(companyAccount(owner.id));
    const service = roadService(w, t, cust, 1_000);
    expect(service.delayMin).toBe(0);
    expect(service.paid).toBeCloseTo((1_000 * 1.2 + rs.callOutFd) * 1.05, 6);
    expect(w.ledger.balance(companyAccount(owner.id)) - o3).toBeCloseTo(1_000 * (1.2 - k.partsShare) + rs.callOutFd, 2);

    // The leg's fuel by the block rule: the first block at the origin, the second at the stop (its margin to the owner), the rest at the pump.
    const o4 = w.ledger.balance(companyAccount(owner.id));
    payLegFuel(w, cust, t, 1_000, r.miles, "test");
    const blockMi = blocked.businesses.fuelRule.blockMi;
    // The first block fuels at the origin: the owner's hub station too, when the road starts at that hub.
    let expected = road.a === cust.homeHub ? ((1_000 * Math.min(blockMi, r.miles)) / r.miles) * sinks.businesses.kinds.fuelStation.marginPct : 0;
    for (let mile = blockMi; mile < r.miles; mile += blockMi) {
      if (Math.abs(mile - road.mile) <= blocked.businesses.fuelRule.stopRangeMi) expected += ((1_000 * Math.min(blockMi, r.miles - mile)) / r.miles) * k.fuelMarginPct;
    }
    expect(expected).toBeGreaterThan(road.a === cust.homeHub ? 1 : 0); // the second block fuels at the stop
    expect(w.ledger.balance(companyAccount(owner.id)) - o4).toBeCloseTo(expected, 2);

    // With no provider in reach, NPC road service at its markup and its wait.
    const far = roadPast(w, null);
    const { t: t2 } = onLeg(w, cust, far.a, far.b, far.mile);
    const npc = roadService(w, t2, cust, 1_000);
    expect(npc.delayMin).toBe(rs.npcHours * 60);
    expect(npc.paid).toBeCloseTo(1_000 * rs.npcMarkup * 1.05, 6);
    w.ledger.assertBalanced();
  });

  it("hires managers from the pool, needs an operations manager past four trucks (one per twenty-five), and the best one's skill sets the edge", () => {
    const w = createWorld({ cfg: sinks, net, feeds: neutralFeeds, seed: 73, keepLedgerEntries: true });
    const a = carrier(w, "A");
    fund(w, a.id, 100_000);
    const k = sinks.labor.managers;
    for (let i = 0; i < k.maint.requiredAbove + 2; i++) createTruck(w, a, "owned", "workhorse", "van");
    expect(opsCap(w, a)).toBe(k.ops.requiredAbove);
    expect(managerBreakdownMult(w, a)).toBe(k.maint.breakdownWithout);
    const without = dispatchProfile(w, a, k.ops.requiredAbove + 2).noise;
    const t = w.trucksByCompany.get(a.id)![0]!;
    const owner = w.staffByCompany.get(a.id)!.find((s) => s.owner)!;
    t.driverId = owner.id;
    owner.truckId = t.id;
    syncTruck(w, t);
    const skill0 = t.driverSkill;
    // The pool has managers; the best operations manager and any maintenance manager are hired at their ask.
    const ops = poolStaff(w, "opsManager").sort((p, q) => q.skill - p.skill || p.id - q.id)[0]!;
    const maint = poolStaff(w, "maintManager")[0]!;
    expect(ops.skill).toBeGreaterThan(0);
    expect(applyAction(w, a.id, { type: "offer_staff", staffId: ops.id, pay: asking(w, ops) })).toEqual({ ok: true });
    expect(applyAction(w, a.id, { type: "offer_staff", staffId: maint.id, pay: asking(w, maint) })).toEqual({ ok: true });
    expect(t.driverSkill).toBeCloseTo(Math.min(1, skill0 + k.ops.skillBonus * ops.skill), 9);
    expect(opsCap(w, a)).toBe(k.ops.requiredAbove + k.ops.span);
    expect(managerBreakdownMult(w, a)).toBeCloseTo(1 - (1 - k.maint.breakdownWith) * maint.skill, 9);
    expect(dispatchProfile(w, a, k.ops.requiredAbove + 2).noise).toBeLessThan(without);
    // Weekly pay: a full week each, a sink.
    const before = w.ledger.balance(companyAccount(a.id));
    payDispatchers(w);
    expect(before - w.ledger.balance(companyAccount(a.id))).toBeCloseTo(ops.pay + maint.pay, 2);
    expect(w.ledger.entries.filter((e) => e.to === "sink:management").reduce((s, e) => s + e.amount, 0)).toBeCloseTo(ops.pay + maint.pay, 2);
    // Let the operations manager go: the cap falls back and the fleet is over it again.
    expect(applyAction(w, a.id, { type: "release_staff", staffId: ops.id })).toEqual({ ok: true });
    expect(opsCap(w, a)).toBe(k.ops.requiredAbove);
    w.ledger.assertBalanced();
  });
});

describe("terrain (0.18.0, Phase A): climb, grades and passes on the road", () => {
  const hilly: EconomyConfig = { ...calm, roads: { ...calm.roads, terrain: { ...calm.roads.terrain, enabled: true } } };

  it("reads the elevation grid, and gives mountain lanes their climb where flat lanes have almost none", () => {
    expect(elevationAt(39.7, -105.0)).toBeGreaterThan(1_400); // Denver
    expect(elevationAt(29.8, -95.4)).toBeLessThan(60); // Houston
    expect(elevationAt(0, 0)).toBe(0); // beyond the map
    const w = createWorld({ cfg: hilly, net, feeds: neutralFeeds, seed: 80 });
    const byClimb = [...w.net.lanes].sort((a, b) => b.climbM / b.miles - a.climbM / a.miles);
    const steep = byClimb[0]!;
    const flat = byClimb.at(-1)!;
    expect(steep.climbM).toBeGreaterThan(1_000);
    expect(steep.mountainMi).toBeGreaterThan(0);
    expect(flat.climbM / flat.miles).toBeLessThan(steep.climbM / steep.miles / 5);
    expect(w.net.lanes.some((l) => l.passMi > 0)).toBe(true);
  });

  it("burns more fuel on a climb, runs slower on grades, and a winter pass can close the road", () => {
    const sure: EconomyConfig = { ...hilly, roads: { ...hilly.roads, terrain: { ...hilly.roads.terrain, closureOddsPerPassMi: 1e6 } } };
    const w = createWorld({ cfg: sure, net, feeds: neutralFeeds, seed: 81, keepLedgerEntries: true });
    const a = carrier(w, "A");
    fund(w, a.id, 50_000);
    const lane = [...w.net.lanes].filter((l) => l.passMi > 0).sort((p, q) => q.climbM - p.climbM)[0]!;
    const r = hubRoute(w, lane.origin, lane.dest)!;
    const t = createTruck(w, a, "owned", "workhorse", "van");
    t.status = "loaded";
    t.hub = lane.origin;
    t.targetHub = lane.dest;
    t.place = PLACE_OF_HUB[lane.origin]!;
    t.targetPlace = PLACE_OF_HUB[lane.dest]!;
    t.remainingMi = r.miles;
    expect(winterNow(w)).toBe(true); // the world starts in January
    beginLeg(w, t, r);
    expect(t.legMiles).toBe(r.miles);
    expect(t.legClimbM).toBeCloseTo(lane.climbM, 3);
    expect(t.legMountainMi).toBeGreaterThan(0);
    expect(t.legPassMi).toBeGreaterThan(0);
    expect(t.breakdownMin).toBeGreaterThanOrEqual(sure.roads.terrain.closureHours[0] * 60); // held by the closure
    // The same miles on the flat against this climb, the same driver at the wheel: the difference is the climb's gallons at the pump price.
    const flat = createTruck(w, a, "owned", "workhorse", "van");
    flat.legMiles = r.miles;
    flat.driverSkill = t.driverSkill;
    t.loadedMi = r.miles;
    flat.loadedMi = r.miles;
    const fuelSunk = () => w.ledger.entries.filter((e) => e.to === "sink:fuel").reduce((s, e) => s + e.amount, 0);
    const f0 = fuelSunk();
    payTripCosts(w, t, "mountain");
    const mountainFuel = fuelSunk() - f0;
    payTripCosts(w, flat, "flat");
    const flatFuel = fuelSunk() - f0 - mountainFuel;
    expect(mountainFuel - flatFuel).toBeCloseTo(sure.roads.terrain.fuelGalPerClimbM * lane.climbM * fuelPriceNow(w), 0);
    w.ledger.assertBalanced();
  });
});

describe("parking (0.18.2): rest areas by traffic, the night at a site or on the shoulder, the planner, owners' prices and spaces", () => {
  const sinks: EconomyConfig = {
    ...calm,
    costs: { ...calm.costs, salesTax: { enabled: true, pct: 0.05 } },
    businesses: { ...calm.businesses, enabled: true, parking: { ...calm.businesses.parking, patrolOdds: 1 } },
  };
  function onLeg(w: World, c: Company, a: number, b: number, mile: number) {
    const t = createTruck(w, c, "owned", "workhorse", "van");
    const r = hubRoute(w, a, b)!;
    t.status = "loaded";
    t.hub = a;
    t.targetHub = b;
    t.place = PLACE_OF_HUB[a]!;
    t.targetPlace = PLACE_OF_HUB[b]!;
    t.legMiles = r.miles;
    t.remainingMi = r.miles - mile;
    t.shiftStartT = 1_000;
    const driver = w.staffByCompany.get(c.id)!.find((s) => s.owner)!;
    t.driverId = driver.id;
    driver.truckId = t.id;
    return { t, r };
  }

  it("sizes every site's rest area by its traffic, and tickets a truck that sleeps on the shoulder unless it broke down", () => {
    const w = createWorld({ cfg: sinks, net, feeds: neutralFeeds, seed: 90, keepLedgerEntries: true });
    const [lo, hi] = sinks.businesses.parking.spaces;
    const busiest = [...w.sites].sort((a, b) => b.traffic - a.traffic)[0]!;
    const quietest = [...w.sites].sort((a, b) => a.traffic - b.traffic)[0]!;
    expect(busiest.spaces).toBe(hi);
    expect(quietest.spaces).toBeGreaterThanOrEqual(lo);
    expect(quietest.spaces).toBeLessThan(busiest.spaces);
    const c = carrier(w, "C");
    fund(w, c.id, 20_000);
    const r = hubRoute(w, 0, 1)!;
    const { t } = onLeg(w, c, 0, 1, r.miles / 2);
    const fines = () => w.ledger.entries.filter((e) => e.to === "sink:fines").reduce((s, e) => s + e.amount, 0);
    parkForTheNight(w, t, null); // the shoulder, certain patrol
    expect(fines()).toBeCloseTo(sinks.businesses.parking.shoulderFineFd, 2);
    expect(w.metrics.days.length).toBe(0);
    // Broken down: legal, no ticket.
    const { t: t2 } = onLeg(w, c, 0, 1, r.miles / 3);
    t2.breakdownMin = 120;
    parkForTheNight(w, t2, null);
    expect(fines()).toBeCloseTo(sinks.businesses.parking.shoulderFineFd, 2);
    // At a public rest area: free, a space taken, the full idling.
    const site = bestOpenSite(w)!;
    const { t: t3 } = onLeg(w, c, 0, 1, 10);
    const idleBefore = w.ledger.entries.filter((e) => e.to === "sink:idle_fuel").reduce((s, e) => s + e.amount, 0);
    parkForTheNight(w, t3, site);
    expect(site.parked).toBe(1);
    expect(w.ledger.entries.filter((e) => e.to === "sink:idle_fuel").reduce((s, e) => s + e.amount, 0) - idleBefore).toBeCloseTo(sinks.costs.idleFuelGalPerDay * fuelPriceNow(w), 1);
    expect(fines()).toBeCloseTo(sinks.businesses.parking.shoulderFineFd, 2);
    w.ledger.assertBalanced();
  });

  it("plans the night at the last site with room the hours reach, and skips a full one", () => {
    const w = createWorld({ cfg: sinks, net, feeds: neutralFeeds, seed: 91 });
    const c = carrier(w, "C");
    // A long road with at least two sites on it.
    const n = w.net.hubs.length;
    let pick: { a: number; b: number; r: ReturnType<typeof hubRoute> } | null = null;
    for (let a = 0; a < n && !pick; a++) for (let b = 0; b < n; b++) {
      const r = a === b ? null : hubRoute(w, a, b);
      if (r && r.miles > 600 && sitesAlong(w, r).length >= 3) { pick = { a, b, r }; break; }
    }
    const { a, b, r } = pick!;
    const along = sitesAlong(w, r!);
    const { t } = onLeg(w, c, a, b, 0);
    const reach = 400;
    const within = along.filter((s) => s.mile > 0.1 && s.mile <= reach);
    expect(within.length).toBeGreaterThan(0);
    const last = within[within.length - 1]!;
    // Not passing it this hour: drive on. Passing it: stop there.
    expect(planNight(w, t, r!, 0, reach, Math.max(0, last.mile - 5))).toBeNull();
    expect(planNight(w, t, r!, 0, reach, last.mile + 5)).toBeCloseTo(last.mile, 6);
    // The leg ends within the hours: no night planned.
    expect(planNight(w, t, r!, 0, r!.miles + 1, 60)).toBeNull();
    // That site full: the previous one with room, or none.
    const lastSite = w.sites[last.site - 1]!;
    lastSite.parked = lastSite.spaces;
    expect(hasRoom(lastSite)).toBe(false);
    const prev = within.filter((s) => s.site !== last.site).at(-1);
    const planned = planNight(w, t, r!, 0, reach, last.mile + 5);
    if (prev) expect(planned).toBeCloseTo(prev.mile, 6);
    else expect(planned).toBeNull();
  });

  it("lets an owner price the parking within the band and buy more spaces through the catalogue split", () => {
    const cat: EconomyConfig = { ...sinks, token: { ...sinks.token, catalogue: { ...sinks.token.catalogue, enabled: true } } };
    const w = createWorld({ cfg: cat, net, feeds: neutralFeeds, seed: 92, keepLedgerEntries: true });
    const owner = carrier(w, "Owner");
    fund(w, owner.id, 2_000_000);
    const site = bestOpenSite(w)!;
    expect(applyAction(w, owner.id, { type: "buy_business", kind: "truckStop", siteId: site.id })).toEqual({ ok: true });
    const stop = businessesOf(w, owner.id)[0]!;
    const [lo, hi] = cat.businesses.parking.priceRange;
    expect(applyAction(w, owner.id, { type: "set_parking_price", businessId: stop.id, fd: hi + 100 })).toEqual({ ok: true });
    expect(stop.parkingFd).toBe(hi);
    expect(applyAction(w, owner.id, { type: "set_parking_price", businessId: stop.id, fd: 0 })).toEqual({ ok: true });
    expect(stop.parkingFd).toBe(lo);
    const spaces = site.spaces;
    const before = w.ledger.balance(companyAccount(owner.id));
    const burnBefore = w.ledger.entries.filter((e) => e.to === "sink:asset_burn").reduce((s, e) => s + e.amount, 0);
    expect(applyAction(w, owner.id, { type: "add_parking", businessId: stop.id })).toEqual({ ok: true });
    const p = cat.businesses.parking;
    const price = p.spacesPerPurchase * p.spacePriceFd * priceIndex(w);
    expect(site.spaces).toBe(spaces + p.spacesPerPurchase);
    expect(before - w.ledger.balance(companyAccount(owner.id))).toBeCloseTo(price * 1.05, 2);
    expect(w.ledger.entries.filter((e) => e.to === "sink:asset_burn").reduce((s, e) => s + e.amount, 0) - burnBefore).toBeCloseTo(price * cat.token.catalogue.split.burn, 2);
    w.ledger.assertBalanced();
  });
});

describe("the trailer pass and the risk corridors (0.18.3)", () => {
  const ops: EconomyConfig = { ...calm, equipmentOps: { ...calm.equipmentOps, enabled: true } };
  const docked: EconomyConfig = { ...ops, docks: { ...calm.docks, enabled: true } };
  const D = calm.time.gameMinutesPerDay;

  it("burns more on a loaded mile than an empty one, runs a loaded reefer's unit by the hour, and pays drivers more on reefer and flatbed miles", () => {
    const van = { ...NEW_WORKHORSE, trailer: "van" as const };
    const reefer = { ...NEW_WORKHORSE, trailer: "reefer" as const };
    const flatbed = { ...NEW_WORKHORSE, trailer: "flatbed" as const };
    const k = ops.equipmentOps;
    const loaded = tripCost(ops, van, 4, 1_000, 1_000);
    const empty = tripCost(ops, van, 4, 1_000, 0);
    expect(loaded.gallons / empty.gallons).toBeCloseTo(k.loadedFuelMult / k.emptyFuelMult, 9);
    expect(tripCost(ops, reefer, 4, 1_000, 1_000).gallons - tripCost(ops, van, 4, 1_000, 1_000).gallons).toBeCloseTo((1_000 / k.reeferUnitMph) * k.reeferUnitGalPerHour, 6);
    expect(tripCost(ops, flatbed, 4, 1_000, 1_000).wages).toBeCloseTo(loaded.wages * k.driverPayMult.flatbed, 6);
    expect(tripCost(ops, reefer, 4, 1_000, 1_000).wages).toBeCloseTo(loaded.wages * k.driverPayMult.reefer, 6);
    // Off, a mile is a mile.
    expect(tripCost(calm, van, 4, 1_000, 0).gallons).toBeCloseTo(tripCost(calm, van, 4, 1_000, 1_000).gallons, 9);
  });

  it("keeps first-come docks to weekday business hours and flatbed to daylight, and books appointment freight into slots", () => {
    const w = createWorld({ cfg: docked, net, feeds: neutralFeeds, seed: 100 });
    const h = docked.docks.hours;
    // Friday 19:00 (day 4: days count from a Monday): first come opens Monday 07:00, daylight Saturday 06:00.
    expect(nextOpen(w, 4 * D + 19 * 60, h.fcfs)).toBe(7 * D + 7 * 60);
    expect(nextOpen(w, 4 * D + 19 * 60, h.daylight)).toBe(5 * D + 6 * 60);
    expect(nextOpen(w, 2 * D + 10 * 60, h.fcfs)).toBe(2 * D + 10 * 60);
    expect(nextOpen(w, 2 * D + 3 * 60, h.fcfs)).toBe(2 * D + 7 * 60);
    // The biggest first-come docks never close; a small town's keep business hours.
    const small = PLACE_ROWS.length - 1;
    expect(aroundTheClock(w, 0)).toBe(true);
    expect(aroundTheClock(w, small)).toBe(false);
    const load = testLoad(w, w.net.lanes[0]!);
    load.equipment = "van";
    load.commodity = COMMODITY_INDEX.grocery;
    expect(dockRule(w, load)).toBe("appointment");
    load.commodity = COMMODITY_INDEX.retail;
    expect(dockRule(w, load)).toBe("fcfs");
    load.equipment = "reefer";
    load.commodity = COMMODITY_INDEX.produce;
    expect(dockRule(w, load)).toBe("appointment");
    // The slot: the estimate plus the lead, on the hour; due at its grace.
    const a = docked.docks.appointment;
    setSlot(w, load, 10_000);
    expect(load.slotT % 60).toBe(0);
    expect(load.slotT).toBeGreaterThanOrEqual(10_000 + a.leadMinutes);
    expect(load.dueT).toBe(load.slotT + a.graceMinutes);
    // Five hours early waits for the window (it opens two hours before the slot); on time, none; past the grace, the next slot hours later.
    expect(deliveryWait(w, load, load.slotT - 300)).toEqual({ minutes: 300 - a.earlyMinutes, missed: false, receiversHours: false });
    expect(deliveryWait(w, load, load.slotT).minutes).toBe(0);
    const late = deliveryWait(w, load, load.slotT + a.graceMinutes + 60);
    expect(late.missed).toBe(true);
    expect(late.minutes).toBeGreaterThanOrEqual(a.nextSlotHours[0] * 60);
    expect(late.minutes).toBeLessThanOrEqual(a.nextSlotHours[1] * 60);
    // Appointment freight ships at any hour; a first-come van load on a Saturday waits for Monday, a small receiver's hours.
    expect(pickupWait(w, load, 5 * D + 23 * 60)).toBe(0);
    load.equipment = "van";
    load.commodity = COMMODITY_INDEX.retail;
    load.originPlace = small;
    load.destPlace = small;
    const sat = deliveryWait(w, load, 5 * D + 10 * 60);
    expect(sat).toEqual({ minutes: 7 * D + 7 * 60 - (5 * D + 10 * 60), missed: false, receiversHours: true });
    expect(pickupWait(w, load, 5 * D + 23 * 60)).toBe(7 * D + 7 * 60 - (5 * D + 23 * 60));
    // A big distribution center takes it at any hour, any day.
    load.destPlace = 0;
    load.originPlace = 0;
    expect(deliveryWait(w, load, 5 * D + 23 * 60).minutes).toBe(0);
    expect(pickupWait(w, load, 6 * D + 2 * 60)).toBe(0);
  });

  it("has a skilled dispatcher price the wait at a closed first-come dock into the load, and an unskilled one barely see it", () => {
    const w = createWorld({ cfg: docked, net, feeds: neutralFeeds, seed: 103 });
    const a = carrier(w, "A");
    const t = createTruck(w, a, "owned", "workhorse", "van");
    const load = testLoad(w, w.net.lanes[0]!);
    load.equipment = "van";
    load.commodity = COMMODITY_INDEX.retail;
    load.routeHours = 6;
    // Small towns at both ends: their docks keep business hours.
    load.originPlace = PLACE_ROWS.length - 1;
    load.destPlace = PLACE_ROWS.length - 2;
    const team = { skill: 1 } as Parameters<typeof dockWaitCost>[4];
    // Picked up at 14:00 on a Friday: unloaded after 20:00, past the receiver's hours: it waits for Monday.
    w.t = 4 * D + 14 * 60;
    const friday = dockWaitCost(w, t, load, 0, team);
    // Picked up at 08:00 on a Tuesday: delivered the same afternoon, no wait.
    w.t = 1 * D + 8 * 60;
    const tuesday = dockWaitCost(w, t, load, 0, team);
    expect(friday).toBeGreaterThan(50 * docked.roads.routing.timeValueFdPerHour);
    expect(tuesday).toBe(0);
    // Appointment freight is booked into a slot; a dispatcher with no skill doesn't see the wait at all.
    w.t = 4 * D + 14 * 60;
    expect(dockWaitCost(w, t, load, 0, { skill: 0 } as Parameters<typeof dockWaitCost>[4])).toBe(0);
    load.commodity = COMMODITY_INDEX.grocery;
    expect(dockWaitCost(w, t, load, 0, team)).toBe(0);
  });

  it("secures a flatbed at the shipper and waits out a closed dock, moving the due time by the wait", () => {
    const w = createWorld({ cfg: docked, net, feeds: neutralFeeds, seed: 101 });
    const a = carrier(w, "A");
    const t = createTruck(w, a, "owned", "workhorse", "flatbed");
    const load = testLoad(w, w.net.lanes[0]!);
    load.equipment = "flatbed";
    load.commodity = COMMODITY_INDEX.steel;
    load.dueT = 1e9;
    const sunday = 6 * D + 12 * 60;
    const wait = 7 * D + 6 * 60 - sunday;
    startLoading(w, t, load, sunday);
    const [lo] = docked.dwell.loadMinutes;
    const [slo] = docked.equipmentOps.flatbedSecureMinutes;
    expect(t.dwellMin).toBeGreaterThanOrEqual(wait + lo + slo);
    expect(load.dueT).toBe(1e9 + wait);
  });

  it("finds the theft hotspots, steals a high-value load from a truck asleep on the shoulder near one, and prices the risk into rates and insurance", () => {
    const th: EconomyConfig = { ...calm, businesses: { ...calm.businesses, enabled: true }, theft: { ...calm.theft, enabled: true, oddsPerLoadedNight: 1e6 } };
    const w = createWorld({ cfg: th, net, feeds: neutralFeeds, seed: 102, keepLedgerEntries: true });
    const idx = (id: string) => w.net.hubs.findIndex((h) => h.id === id);
    const la = w.net.hubs[idx("LAX")]!;
    const fargo = w.net.hubs[idx("FAR")]!;
    expect(theftRiskAt(w, la.lat, la.lon)).toBeGreaterThan(2.5);
    expect(theftRiskAt(w, fargo.lat, fargo.lon)).toBe(1);
    // A hotspot lane pays a premium; a lane between quiet hubs doesn't. High-value freight pays more on every load.
    expect(theftRatePerMile(w, idx("LAX"), idx("DAL"), "van")).toBeGreaterThan(0);
    expect(theftRatePerMile(w, idx("FAR"), idx("BOI"), "van")).toBe(0);
    expect(highValueMult(th, COMMODITY_INDEX.electronics)).toBeGreaterThan(1);
    expect(highValueMult(th, COMMODITY_INDEX.hay)).toBe(1);
    // A loaded truck thirty miles out of Los Angeles, asleep on the shoulder.
    const c = carrier(w, "C");
    fund(w, c.id, 50_000);
    const lane = w.net.lanes.find((l) => l.origin === idx("LAX"))!;
    const r = hubRoute(w, lane.origin, lane.dest)!;
    const t = createTruck(w, c, "owned", "workhorse", "van");
    t.status = "loaded";
    t.hub = lane.origin;
    t.targetHub = lane.dest;
    t.place = PLACE_OF_HUB[lane.origin]!;
    t.targetPlace = PLACE_OF_HUB[lane.dest]!;
    t.legMiles = r.miles;
    t.remainingMi = r.miles - 30;
    t.shiftStartT = 1_000;
    const driver = w.staffByCompany.get(c.id)!.find((s) => s.owner)!;
    t.driverId = driver.id;
    driver.truckId = t.id;
    const load = testLoad(w, lane);
    load.commodity = COMMODITY_INDEX.electronics;
    load.cargoValue = 20_000;
    load.status = "inTransit";
    load.carrierId = c.id;
    load.truckId = t.id;
    w.loads.set(load.id, load);
    t.loadId = load.id;
    const claims = () => w.ledger.entries.filter((e) => e.to === "sink:cargo_claim").reduce((s, e) => s + e.amount, 0);
    const before = claims();
    parkForTheNight(w, t, null);
    expect(w.loads.has(load.id)).toBe(false);
    expect(t.loadId).toBeNull();
    expect(t.status).toBe("repositioning");
    expect(claims() - before).toBeCloseTo(th.safety.crash.cargoDeductibleFd, 2);
    expect(t.breakdownMin).toBeGreaterThanOrEqual(th.theft.reportHours * 60);
    expect(c.nightRisk).toBeGreaterThan(1);
    // The insurer prices where the fleet sleeps.
    c.nightRisk = 3;
    const risky = quote(w, c).annualPerTruck;
    c.nightRisk = th.theft.insuranceRefExposure;
    expect(risky).toBeGreaterThan(quote(w, c).annualPerTruck);
    w.ledger.assertBalanced();
  });
});

describe("the bear-case fixes (EVE plan step 2): selling often costs more, and a falling price tightens the door", () => {
  it("adds to the sell fee past the free selling days, and shrinks the daily limit while the price is below its weekly average", () => {
    const fixes: EconomyConfig = {
      ...calm,
      seasonClose: { ...calm.seasonClose, enabled: false },
      token: {
        ...calm.token,
        enabled: true,
        launch: { ...calm.token.launch, seedUsd: 0 },
        exchange: { ...calm.token.exchange, frequency: { ...calm.token.exchange.frequency, enabled: true }, fallingLimit: { ...calm.token.exchange.fallingLimit, enabled: true } },
      },
    };
    const w = createWorld({ cfg: fixes, net, feeds: neutralFeeds, seed: 58, keepLedgerEntries: true });
    const a = carrier(w, "A");
    fund(w, a.id, 100_000);
    a.milesTotal = 1_000;
    launchToken(w);
    a.usd.wallet = 20_000;
    expect(applyAction(w, a.id, { type: "buy_fd", usd: 20_000 })).toEqual({ ok: true });
    const fq = fixes.token.exchange.frequency;
    const extra: number[] = [];
    for (let d = 0; d < fq.freeSellDays + 3; d++) {
      extra.push(frequencyFee(w, a));
      expect(applyAction(w, a.id, { type: "sell_fd", fd: 100 })).toEqual({ ok: true });
      w.t += w.cfg.time.gameMinutesPerDay;
    }
    // Free for the first days, then a step more for each further day with a sale in the window.
    expect(extra.slice(0, fq.freeSellDays)).toEqual(new Array(fq.freeSellDays).fill(0));
    expect(extra[fq.freeSellDays]).toBeCloseTo(fq.perSellDay, 9);
    expect(extra[fq.freeSellDays + 2]).toBeCloseTo(3 * fq.perSellDay, 9);
    // A falling price: the last week traded well above today, so the limit shrinks, never below its floor.
    const now = fdPriceUsd(w);
    const k = fixes.token.exchange;
    w.token.priceHistory = new Array(7).fill(now * 1.25);
    expect(sellLimitShare(w)).toBeCloseTo(k.dailySellShareOfPool * Math.max(k.fallingLimit.minShare, (1 / 1.25) ** k.fallingLimit.power), 9);
    w.token.priceHistory = new Array(7).fill(now * 10);
    expect(sellLimitShare(w)).toBeCloseTo(k.dailySellShareOfPool * k.fallingLimit.minShare, 9);
    w.token.priceHistory = new Array(7).fill(now * 0.9);
    expect(sellLimitShare(w)).toBe(k.dailySellShareOfPool);
    w.ledger.assertBalanced();
  });
});

import { describe, expect, it } from "vitest";
import { economyConfig as cfg, type EconomyConfig } from "@lanes/config";
import { neutralFeeds, syntheticCassCycle } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  applyAction,
  companyAccount,
  condition,
  createWorld,
  marketValue,
  chargeHoldingCost,
  clearBuyback,
  launchToken,
  fdPriceUsd,
  sellableFd,
  weeklyToken,
  EXCHANGE_ACCOUNT,
  runDays,
} from "@lanes/engine";
import { ceilingFd, outstandingFd, queuedAirdropFd } from "../src/ceiling.js";
import { net, calm, fund, carrier } from "./engine-kit.js";

describe("a seasons-off economy: holding cost, insolvency, broker risk", () => {
  const off: EconomyConfig = { ...cfg, seasonClose: { ...cfg.seasonClose, enabled: false } };

  it("charges 2% a week on cash above working capital, and on the finance pool's idle cash", () => {
    const w = createWorld({ cfg: off, net, feeds: neutralFeeds, seed: 21, keepLedgerEntries: true });
    const rich = carrier(w, "Rich");
    const small = carrier(w, "Small");
    fund(w, rich.id, 200_000 - w.ledger.balance(companyAccount(rich.id)));
    fund(w, small.id, 20_000 - w.ledger.balance(companyAccount(small.id)));
    rich.weeklySpend = [10_000, 10_000, 10_000, 10_000]; // working capital 40k
    applyAction(w, rich.id, { type: "deposit_finance", amountFd: 50_000 });
    chargeHoldingCost(w);
    const charges = w.ledger.entries.filter((e) => e.to === "sink:holding_cost");
    expect(charges.find((e) => e.from === companyAccount(rich.id))!.amount).toBeCloseTo((150_000 - 40_000) * 0.02, 2);
    expect(charges.find((e) => e.from === companyAccount(small.id))).toBeUndefined(); // under the 25k floor
    expect(charges.find((e) => e.ref === "holding:pool")!.amount).toBeCloseTo(50_000 * 0.02, 2);
  });

  it("liquidates a company deep in the red, fire-sells its trucks and restarts it on the free path", () => {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 22, keepLedgerEntries: true });
    const failing = carrier(w, "Failing");
    const truck = addTruck(w, failing, "owned", "workhorse", "van");
    fund(w, failing.id, 50_000);
    applyAction(w, failing.id, { type: "buy_facility", facility: "warehouse", hubId: "DAL" });
    w.ledger.post(w.t, companyAccount(failing.id), "sink:fuel", w.ledger.balance(companyAccount(failing.id)) + 10_000, "test");
    runDays(w, 28); // four weekly solvency checks
    expect(failing.liquidatingSince).not.toBeNull();
    expect(w.facilities[0]!.ownerId).toBe(0); // closed, slot back in supply
    expect(w.facilitySupply.warehouse).toBe(cfg.facilities.types.warehouse.pocCap);
    runDays(w, 1);
    const listing = w.listings.find((l) => l.truckId === truck.id && l.status === "open")!;
    expect(listing.sellerId).toBe(failing.id);
    const buyer = carrier(w, "Vulture");
    addTruck(w, buyer, "owned", "workhorse", "van");
    fund(w, buyer.id, 50_000);
    expect(applyAction(w, buyer.id, { type: "buy_listing", listingId: listing.id })).toEqual({ ok: true });
    // The fleet is gone, but a bankrupt sits out a couple of weeks before the restart.
    runDays(w, 1);
    expect(failing.liquidatingSince).not.toBeNull();
    runDays(w, cfg.insolvency.restartAfterDays);
    expect(failing.liquidatingSince).toBeNull();
    expect(failing.bankruptcies).toBe(1);
    // The rest of the debt is written off; since then the fresh NPC truck has only burned idle fuel sitting (0.17.0).
    const writeOff = w.ledger.entries.findIndex((e) => e.from === "faucet:bankruptcy_writeoff");
    expect(writeOff).toBeGreaterThanOrEqual(0);
    const since = w.ledger.entries.slice(writeOff + 1).filter((e) => e.from === companyAccount(failing.id) || e.to === companyAccount(failing.id));
    expect(since.every((e) => e.to === "sink:idle_fuel")).toBe(true);
    expect(w.ledger.balance(companyAccount(failing.id)) + since.reduce((s, e) => s + e.amount, 0)).toBeCloseTo(0, 2);
    expect(w.trucksByCompany.get(failing.id)!.map((t) => t.lease)).toEqual(["npc"]);
  });

  it("squeezes brokers when spot runs above their contract rate, and makes them pay carriers when shippers default", () => {
    const always: EconomyConfig = { ...calm, brokerRisk: { ...calm.brokerRisk, defaultRate: 1 } };
    // Contracts are signed in a calm market; on day 2 weather lifts spot rates by half and the contract index lags behind.
    const w = createWorld({ cfg: always, net, feeds: { ...neutralFeeds, weather: (_hub: string, day: number) => (day >= 2 ? 1.5 : 1) }, seed: 23, keepLedgerEntries: true });
    populate(w, { freeOwnerOperators: 40, fleets: 10, brokers: 3 });
    runDays(w, 3);
    const brokered = [...w.loads.values()].filter((l) => l.brokerId !== null && l.postedRound >= w.round - 1);
    expect(brokered.length).toBeGreaterThan(0);
    expect(brokered.every((l) => l.shipperRate < l.spotShipperRate)).toBe(true);
    runDays(w, 6, ruleBotHook);
    // Every shipper defaults here, so brokers collect nothing on delivery but still pay carriers.
    expect(w.metrics.days.reduce((s, d) => s + d.shipperDefaults, 0)).toBeGreaterThan(0);
    const brokerAccts = new Set(w.companies.filter((c) => c.role === "broker").map((c) => companyAccount(c.id)));
    const paidOnDelivery = w.ledger.entries.filter((e) => e.from === "faucet:npc_shipper" && brokerAccts.has(e.to) && e.ref.startsWith("load:"));
    expect(paidOnDelivery).toHaveLength(0); // and no NPC carrier covers a brokered load any more (0.17.0)
    expect(w.ledger.entries.some((e) => e.to === "sink:npc_carrier")).toBe(false);
  });
});

describe("free entry", () => {
  it("leases extra trucks only to carriers that own one, on the 15% share plus a minimum rent", () => {
    const w = createWorld({ cfg: calm, net, feeds: neutralFeeds, seed: 31, keepLedgerEntries: true });
    const c = carrier(w);
    expect(applyAction(w, c.id, { type: "lease_truck", trailer: "reefer" })).toEqual({ ok: false, reason: "you need to own a truck before leasing more" });
    addTruck(w, c, "owned", "workhorse", "van");
    fund(w, c.id, 10_000);
    expect(applyAction(w, c.id, { type: "lease_truck", trailer: "reefer" })).toEqual({ ok: true });
    const leased = w.trucksByCompany.get(c.id)!.find((t) => t.lease === "lessor")!;
    expect(leased.trailer).toBe("reefer");
    expect(w.lessor.out).toBe(1);
    expect(condition(cfg, leased)).toBe(cfg.wear.npcLeaseCondition);
    expect(marketValue(cfg, leased, 0)).toBe(0);
    expect(applyAction(w, c.id, { type: "return_lease", truckId: leased.id })).toEqual({ ok: false, reason: "the minimum lease term isn't over" });
    // An idle leased truck still pays the minimum rent each week.
    runDays(w, 7);
    const rent = w.ledger.entries.filter((e) => e.ref === `rent:${leased.id}`).reduce((s, e) => s + e.amount, 0);
    expect(rent).toBeCloseTo(cfg.freeEntry.leases.minWeeklyFd, 2);
    runDays(w, cfg.freeEntry.leases.minTermDays);
    expect(applyAction(w, c.id, { type: "return_lease", truckId: leased.id })).toEqual({ ok: true });
    expect(w.lessor.out).toBe(0);
    expect(w.trucksByCompany.get(c.id)!.some((t) => t.lease === "lessor")).toBe(false);
  });

  it("caps leases at what the lessor has out", () => {
    const tight: EconomyConfig = { ...calm, freeEntry: { ...calm.freeEntry, leases: { ...calm.freeEntry.leases, startFleet: 1 } } };
    const w = createWorld({ cfg: tight, net, feeds: neutralFeeds, seed: 32 });
    const a = carrier(w, "A");
    const b = carrier(w, "B");
    addTruck(w, a, "owned", "workhorse", "van");
    addTruck(w, b, "owned", "workhorse", "van");
    expect(applyAction(w, a.id, { type: "lease_truck", trailer: "van" }).ok).toBe(true);
    expect(applyAction(w, b.id, { type: "lease_truck", trailer: "van" })).toEqual({ ok: false, reason: "the lessor has no trucks left to lease" });
  });
});

describe("buyback auction", () => {
  const bb: EconomyConfig = { ...calm, seasonClose: { ...calm.seasonClose, enabled: false }, buyback: { enabled: true, usdPerWeek: 1_000 } };

  it("fills the cheapest offers at one clearing price and burns the FD", () => {
    const w = createWorld({ cfg: bb, net, feeds: neutralFeeds, seed: 33, keepLedgerEntries: true });
    const [a, b, c] = [carrier(w, "A"), carrier(w, "B"), carrier(w, "C")];
    for (const x of [a, b, c]) fund(w, x.id, 200_000);
    applyAction(w, a.id, { type: "offer_fd", amountFd: 50_000, minPriceUsd: 0.005 });
    applyAction(w, b.id, { type: "offer_fd", amountFd: 100_000, minPriceUsd: 0.008 });
    applyAction(w, c.id, { type: "offer_fd", amountFd: 100_000, minPriceUsd: 0.02 });
    const before = w.ledger.supply();
    const spentBefore = w.ledger.outflowCents(companyAccount(a.id));
    const week = clearBuyback(w);
    // A fills fully; B fills in part at its own minimum, which sets the price; C misses.
    expect(week.priceUsd).toBeCloseTo(0.008, 9);
    expect(week.spentUsd).toBeCloseTo(1_000, 6);
    expect(week.boughtFd).toBeCloseTo(1_000 / 0.008, 4);
    expect(a.usd.out).toBeCloseTo(50_000 * 0.008, 6);
    expect(c.usd.out).toBe(0);
    expect(before - w.ledger.supply()).toBeCloseTo(week.boughtFd, 1);
    expect(w.buyback.lastFill.get(a.id)).toBe(1);
    expect(w.buyback.lastFill.get(c.id)).toBe(0);
    // Selling FD isn't spending: it doesn't count toward working capital.
    expect(w.ledger.outflowCents(companyAccount(a.id))).toBe(spentBefore);
  });

  it("spends the whole budget when little is offered, so the price rises", () => {
    const w = createWorld({ cfg: bb, net, feeds: neutralFeeds, seed: 34 });
    const a = carrier(w, "A");
    fund(w, a.id, 20_000);
    applyAction(w, a.id, { type: "offer_fd", amountFd: 10_000, minPriceUsd: 0 });
    const week = clearBuyback(w);
    expect(week.priceUsd).toBeCloseTo(0.1, 9);
    expect(a.usd.out).toBeCloseTo(1_000, 6);
  });
});

describe("token", () => {
  // The treasury mechanism is tested with a stand-in product revenue; the live config has none.
  const tk: EconomyConfig = { ...calm, seasonClose: { ...calm.seasonClose, enabled: false }, token: { ...calm.token, enabled: true, treasury: { ...calm.token.treasury, productUsdPerCompanyWeek: 5 } } };

  function launched(seed: number) {
    const w = createWorld({ cfg: tk, net, feeds: neutralFeeds, seed, keepLedgerEntries: true });
    const a = carrier(w, "A");
    const b = carrier(w, "B");
    fund(w, a.id, 100_000);
    a.milesTotal = 3_000;
    b.milesTotal = 1_000;
    launchToken(w);
    return { w, a, b };
  }

  it("burns beta FD above working capital at launch, locks the rest, and opens the pool at the launch price", () => {
    const { w, a } = launched(35);
    const keep = cfg.holdingCost.minProtectedFd;
    expect(w.ledger.balance(companyAccount(a.id)) - (a.airdrop!.unlockedFd)).toBeCloseTo(keep, 2);
    expect(w.ledger.locked(companyAccount(a.id))).toBeCloseTo(keep, 2);
    // The pool is as deep as the float that survived the reset, and the launch price is the seed over it.
    const L = w.token.launch!;
    expect(w.ledger.balance(EXCHANGE_ACCOUNT)).toBeCloseTo(L.floatFd * tk.token.launch.poolDepthShareOfFloat, 2);
    expect(w.token.launchPriceUsd).toBeCloseTo(tk.token.launch.seedUsd / L.liquidityFd, 12);
    expect(fdPriceUsd(w)).toBeCloseTo(w.token.launchPriceUsd, 12);
    expect(w.token.floorUsd).toBe(0); // two-sided: buyers pay the pool's price, no floor
    // Only the airdrop's launch slice is sellable; working capital is spend-only.
    expect(sellableFd(w, a)).toBeCloseTo(a.airdrop!.unlockedFd, 2);
    expect(applyAction(w, a.id, { type: "sell_fd", fd: a.airdrop!.unlockedFd + 100 }).ok).toBe(false);
    w.ledger.assertBalanced();
  });

  it("splits the airdrop by Miles, capped per company, and unlocks it only in weeks with loads", () => {
    const { w, a, b } = launched(36);
    const cap = tk.token.airdrop.fd * tk.token.airdrop.capShare;
    expect(a.airdrop!.totalFd).toBeCloseTo(cap, 2); // 75% of Miles, capped at 1%
    expect(b.airdrop!.totalFd).toBeCloseTo(cap, 2);
    expect(a.airdrop!.unlockedFd).toBeCloseTo(cap * tk.token.airdrop.atLaunch, 2);
    a.loadsThisWeek = tk.token.airdrop.loadsPerWeek;
    b.loadsThisWeek = 0;
    weeklyToken(w);
    const slice = (cap * (1 - tk.token.airdrop.atLaunch)) / tk.token.airdrop.unlockWeeks;
    expect(a.airdrop!.unlockedFd).toBeCloseTo(cap * tk.token.airdrop.atLaunch + slice, 2);
    expect(b.airdrop!.forfeitedFd).toBeCloseTo(slice, 2);
    expect(applyAction(w, b.id, { type: "claim_airdrop_now" }).ok).toBe(true);
    expect(b.airdrop!.unlockedFd + b.airdrop!.forfeitedFd).toBeCloseTo(cap, 2);
  });

  it("trades on a constant-product pool: buy fees go to the treasury, sell fees are burned", () => {
    const { w, a } = launched(37);
    a.usd.wallet = 1_000;
    const spentBefore = w.ledger.outflowCents(companyAccount(a.id)); // the authority fee at formation
    const k = w.token.poolUsd * w.ledger.balance(EXCHANGE_ACCOUNT);
    const before = w.ledger.balance(companyAccount(a.id));
    expect(applyAction(w, a.id, { type: "buy_fd", usd: 1_000 }).ok).toBe(true);
    const bought = w.ledger.balance(companyAccount(a.id)) - before;
    expect(w.token.treasury.feeUsd).toBeCloseTo(1_000 * tk.token.exchange.buyFeePct, 6);
    expect(w.token.poolUsd * w.ledger.balance(EXCHANGE_ACCOUNT)).toBeCloseTo(k, -4);
    expect(fdPriceUsd(w)).toBeGreaterThan(w.token.launchPriceUsd);
    // Bought FD is unlocked; selling it back pays the burned sell fee plus the round trip. The fee
    // rises with the sale's price impact (the whale rules, 0.18.0).
    const poolFd = w.ledger.balance(EXCHANGE_ACCOUNT);
    expect(applyAction(w, a.id, { type: "sell_fd", fd: bought }).ok).toBe(true);
    expect(a.usd.out).toBeLessThan(1_000 * (1 - tk.token.exchange.sellFeePct));
    const burned = w.ledger.entries.filter((e) => e.to === "sink:exchange_fee").reduce((s, e) => s + e.amount, 0);
    const x = tk.token.exchange;
    expect(burned).toBeCloseTo(bought * Math.min(x.sellFeeMax, x.sellFeePct + x.sellFeePerImpact * (bought / (poolFd + bought))), 1);
    // Swaps aren't spending, and neither is the launch burn.
    expect(w.ledger.outflowCents(companyAccount(a.id))).toBe(spentBefore);
    w.ledger.assertBalanced();
  });

  it("taxes only a week's operating profit above the allowance, and buys back FD with half the treasury's revenue", () => {
    const { w, a, b } = launched(38);
    a.operating.revenueFd += 20_000;
    a.operating.costFd += 6_000; // a 14,000 FD week: the part above the exemption is taxed
    b.operating.costFd += 3_000; // a losing week pays nothing
    const poolBefore = w.ledger.balance(EXCHANGE_ACCOUNT);
    weeklyToken(w);
    const tax = (id: number) => w.ledger.entries.filter((e) => e.ref === `tax:${id}`).reduce((s, e) => s + e.amount, 0);
    expect(tax(a.id)).toBeCloseTo((14_000 - tk.token.profitTaxAllowanceFd) * tk.token.profitTaxRate, 2);
    expect(tax(b.id)).toBe(0);
    expect(w.token.treasury.productUsd).toBeCloseTo(2 * tk.token.treasury.productUsdPerCompanyWeek, 6);
    // The week's buyback share is spent a seventh a day over the next week.
    runDays(w, 6);
    expect(w.token.treasury.buybackUsd).toBeCloseTo((6 / 7) * w.token.treasury.productUsd * tk.token.treasury.buybackShare, 6);
    expect(w.ledger.balance(EXCHANGE_ACCOUNT)).toBeLessThan(poolBefore);
    w.ledger.assertBalanced();
  });

  it("launches on its own at the end of beta in a populated world, with the ledger balanced", () => {
    const short: EconomyConfig = { ...tk, token: { ...tk.token, betaYears: 0.1 } };
    const w = createWorld({ cfg: short, net, feeds: neutralFeeds, seed: 39 });
    populate(w, { freeOwnerOperators: 40, fleets: 8, brokers: 4 });
    runDays(w, Math.round(0.1 * cfg.time.daysPerSeason) + 14, ruleBotHook);
    expect(w.token.launchDay).toBe(Math.round(0.1 * cfg.time.daysPerSeason)); // the first live day
    expect(w.token.priceHistory.length).toBeGreaterThan(10);
    expect(w.metrics.days.at(-1)!.priceUsd).toBeGreaterThan(0);
  });

  it("replays exactly from the seed, newcomers and trading included", () => {
    const short: EconomyConfig = { ...tk, token: { ...tk.token, betaYears: 0.05, newCompanies: { ...tk.token.newCompanies, perWeek: 3 } } };
    const run = () => {
      const w = createWorld({ cfg: short, net, feeds: { ...neutralFeeds, cycle: syntheticCassCycle({ seed: 40 }) }, seed: 40 });
      populate(w, { freeOwnerOperators: 30, fleets: 6, brokers: 3 });
      runDays(w, 40, ruleBotHook);
      return { prices: w.token.priceHistory, companies: w.companies.length, supply: w.ledger.supply() };
    };
    expect(run()).toEqual(run());
  });
});

describe("the supply ceiling (2026-10-31): complete supply control", () => {
  // A circular economy that launches at day ~36, with the vest selling from launch so it can be held.
  const ceil = (over: Partial<EconomyConfig["token"]["supplyCeiling"]>, betaYears = 0.1): EconomyConfig => ({
    ...calm,
    seasonClose: { ...calm.seasonClose, enabled: false },
    token: {
      ...calm.token,
      enabled: true,
      betaYears,
      circular: { ...calm.token.circular, enabled: true },
      treasury: { ...calm.token.treasury, vest: { ...calm.token.treasury.vest, cliffWeeks: 0 } },
      supplyCeiling: { ...calm.token.supplyCeiling, enabled: true, ...over },
    },
  });

  it("holds the airdrop's slices and the vest while there's no room, and pays the queue back once there is", () => {
    // No room: the dial can't cut (its floor is normal rates) and the target sits far under the supply.
    const w = createWorld({ cfg: ceil({ growth: 0, rateFloor: 1, headroom: 0.5 }), net, feeds: neutralFeeds, seed: 61 });
    populate(w, { freeOwnerOperators: 40, fleets: 8, brokers: 4 });
    runDays(w, Math.round(0.1 * cfg.time.daysPerSeason) + 30, ruleBotHook);
    const st = w.token.ceiling;
    expect(st.baseFd).toBeGreaterThan(0);
    expect(ceilingFd(w)).toBeCloseTo(st.baseFd!, 6); // a flat path
    expect(st.weeksHolding).toBeGreaterThanOrEqual(3);
    expect(st.vestHeldWeeks).toBe(st.weeksHolding);
    expect(w.token.treasury.vestedFd).toBe(0);
    const queued = queuedAirdropFd(w);
    expect(queued).toBeGreaterThan(0);
    // Owed, not lost: unlocked slices are either paid or queued.
    const unlocked = w.companies.reduce((s, c) => s + (c.airdrop?.unlockedFd ?? 0), 0);
    expect(w.token.airdrop.mintedFd + queued + w.token.airdrop.forfeitedFd).toBeGreaterThanOrEqual(unlocked - 0.01);
    // Room again (the path steepens well past what this fast-growing test world adds, and the headroom
    // goes): the queue is paid out of it.
    const k = w.cfg.token.supplyCeiling as { growth: number; headroom: number };
    k.growth = 100;
    k.headroom = 0;
    const minted = w.token.airdrop.mintedFd;
    runDays(w, 21, ruleBotHook);
    expect(st.releasedFd).toBeGreaterThan(0);
    expect(queuedAirdropFd(w)).toBeLessThan(queued);
    expect(w.token.airdrop.mintedFd).toBeGreaterThan(minted);
    w.ledger.assertBalanced();
  });

  it("keeps the dial between its floor and the rates at launch, cutting while the supply runs over its path", () => {
    // A small test world grows far faster than its sinks after launch, so the flat path is overrun: the dial
    // cuts to its floor and stays within bounds, and the payouts wait. (Whether the full economy stays under
    // its path is the batches' question.)
    const w = createWorld({ cfg: ceil({ growth: 0, headroom: 0.02, stepPerWeek: 0.05, rateFloor: 0.8 }), net, feeds: neutralFeeds, seed: 62 });
    populate(w, { freeOwnerOperators: 40, fleets: 8, brokers: 4 });
    const mults: number[] = [];
    runDays(w, Math.round(0.1 * cfg.time.daysPerSeason) + 60, ruleBotHook, (d) => {
      if (d.ceilingFd > 0) mults.push(d.rateMult);
    });
    expect(mults.length).toBeGreaterThan(50);
    // The dial runs from where rates stood at launch down to 80% of that, never above it.
    const top = w.token.ceiling.launchMult;
    for (const m of mults) {
      expect(m).toBeGreaterThanOrEqual(0.8 * top - 1e-9);
      expect(m).toBeLessThanOrEqual(top + 1e-9);
    }
    expect(outstandingFd(w)).toBeGreaterThan(ceilingFd(w));
    expect(Math.min(...mults)).toBeCloseTo(0.8 * top, 9);
    expect(w.token.ceiling.weeksAtFloor).toBeGreaterThan(0);
    expect(w.token.ceiling.weeksHolding).toBeGreaterThan(0);
    expect(queuedAirdropFd(w)).toBeGreaterThan(0);
  });

  it("replays exactly from the seed with the ceiling on", () => {
    const run = () => {
      const w = createWorld({ cfg: ceil({ growth: 0.1, headroom: 0.02, rateFloor: 0.8 }, 0.05), net, feeds: { ...neutralFeeds, cycle: syntheticCassCycle({ seed: 63 }) }, seed: 63 });
      populate(w, { freeOwnerOperators: 30, fleets: 6, brokers: 3 });
      runDays(w, 45, ruleBotHook);
      return { prices: w.token.priceHistory, supply: w.ledger.supply(), mult: w.stab.rateMult, queued: queuedAirdropFd(w), ceiling: w.token.ceiling };
    };
    expect(run()).toEqual(run());
  });
});

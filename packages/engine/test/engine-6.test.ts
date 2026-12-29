import { describe, expect, it } from "vitest";
import { economyConfig as cfg, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, syntheticCassCycle } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  applyAction,
  companyAccount,
  createWorld,
  formCompany,
  Ledger,
  bill,
  stakeDiscount,
  truckCap,
  weeklyVest,
  brokerLicensed,
  restart,
  startLiquidation,
  contractAccount,
  HOLDER_NPC_FACTOR,
  dailyReceivables,
  seasonAirdrop,
  poolAccount,
  quote,
  signPolicy,
  exitAccount,
  launchToken,
  fdPriceUsd,
  sellableFd,
  weeklyToken,
  EXCHANGE_ACCOUNT,
  runDays,
  factoringRate,
  brokerApFd,
  bookingCapBlock,
  apCapBlock,
  brokerBooks,
  CIRCULAR_BURNS,
  BURN_TAGS,
  processLiquidations,
  bandState,
  dailyPopulationDial,
  dialState,
  lockSlash,
  activeLocks,
  noteDiscount,
  type World,
} from "@lanes/engine";
import { stakeAccount } from "../src/staking.js";
import type { Truck } from "../src/types.js";
import {
  bridgeAccount,
  bridgeDelayDays,
  buyFeeRate,
  convictionForfeit,
  dailyBridge,
  launchFeeRate,
  launchTaxRate,
  sizeFeeRate,
} from "../src/token.js";
import { logbookCatalogue } from "../src/logbook.js";
import { dailyLadder, layerBlock, layerOpen } from "../src/ladder.js";
import { dealerPrice, deliverOrders, lotPrice } from "../src/dealer.js";
import { salesTaxOn } from "../src/salesTax.js";
import {
  bountyAccount,
  crewFeeFd,
  crewOn,
  crewStakeAccount,
  crewStrike,
  fenceShareOf,
  notoriety,
} from "../src/robbery.js";
import { truckValue } from "../src/dealer.js";
import { stealCargo } from "../src/risk.js";
import { chopBoardMult, chopBoardPrice, crewById, heatOf, lotFeeFd, lotOdds, yardCut } from "../src/backlot.js";
import { lotStrike } from "../src/robbery.js";
import { complianceReview } from "../src/safety.js";
import { dayOf } from "../src/clock.js";
import { ordersWaitForHand } from "../src/standingOrders.js";
import { hubMiles } from "../src/world.js";
import type { StandingOrder } from "../src/types.js";
import { net, calm, fund, carrier, testLoad } from "./engine-kit.js";

describe("the daily price band (Jeff, 2026-10-31): ±15% a day for the first three real months", () => {
  it("fills a buy only up to today's high and a sale only down to today's low, the rest waiting; off after its days", () => {
    const banded: EconomyConfig = {
      ...calm,
      seasonClose: { ...calm.seasonClose, enabled: false },
      token: { ...calm.token, enabled: true, exchange: { ...calm.token.exchange, dailySellShareOfPool: 0, priceBand: { ...calm.token.exchange.priceBand, enabled: true } } },
    };
    const w = createWorld({ cfg: banded, net, feeds: neutralFeeds, seed: 59, keepLedgerEntries: true });
    const a = carrier(w, "A");
    fund(w, a.id, 100_000);
    a.milesTotal = 1_000;
    launchToken(w);
    const k = banded.token.exchange.priceBand;
    const open = fdPriceUsd(w);
    expect(open).toBeGreaterThan(0);
    // A buy many times the band's depth fills to today's high and no further; the rest of the dollars wait.
    a.usd.wallet = w.token.poolUsd * 10;
    expect(applyAction(w, a.id, { type: "buy_fd", usd: a.usd.wallet })).toEqual({ ok: true });
    expect(fdPriceUsd(w) / (open * (1 + k.pct))).toBeCloseTo(1, 6); // to the cent the ledger keeps
    expect(a.usd.wallet).toBeGreaterThan(w.token.poolUsd * 5);
    expect(w.token.bandClips).toBe(1);
    expect(applyAction(w, a.id, { type: "buy_fd", usd: 100 })).toEqual({ ok: false, reason: "the price is at today's upper limit" });
    // The next day opens where the last one closed: a sale far past the band fills down to today's low, net of its fee.
    w.t += w.cfg.time.gameMinutesPerDay;
    const open2 = fdPriceUsd(w);
    fund(w, a.id, w.ledger.balance(EXCHANGE_ACCOUNT) * 5);
    const held = sellableFd(w, a);
    expect(applyAction(w, a.id, { type: "sell_fd", fd: held })).toEqual({ ok: true });
    expect(fdPriceUsd(w) / (open2 * (1 - k.pct))).toBeCloseTo(1, 6);
    expect(sellableFd(w, a)).toBeGreaterThan(held / 2);
    expect(w.token.bandClips).toBe(2);
    expect(applyAction(w, a.id, { type: "sell_fd", fd: 100 })).toEqual({ ok: false, reason: "the price is at today's lower limit" });
    // After its days, no band.
    w.t = (w.token.launchDay! + k.days) * w.cfg.time.gameMinutesPerDay;
    const p = fdPriceUsd(w);
    a.usd.wallet = w.token.poolUsd * 10;
    expect(applyAction(w, a.id, { type: "buy_fd", usd: a.usd.wallet })).toEqual({ ok: true });
    expect(fdPriceUsd(w)).toBeGreaterThan(p * 2);
    expect(w.token.bandClips).toBe(2);
    w.ledger.assertBalanced();
  });
});

describe("the launch on a standard pool (Jeff, 2026-11-01, option A): the opening auction and the pool's launch fees", () => {
  const tokenOn = (over: Partial<EconomyConfig["token"]>): EconomyConfig => ({ ...calm, seasonClose: { ...calm.seasonClose, enabled: false }, token: { ...calm.token, enabled: true, ...over } });

  it("the auction: bids held to the cap, the tranche sold at one price for every dollar bid, every dollar into the pool, which opens at that price", () => {
    const au = tokenOn({ launch: { ...calm.token.launch, auction: { ...calm.token.launch.auction, enabled: true, trancheFd: 1_000_000, capUsd: 1_000 } } });
    const w = createWorld({ cfg: au, net, feeds: neutralFeeds, seed: 63, keepLedgerEntries: true });
    const a = carrier(w, "A");
    const b = carrier(w, "B");
    a.usd.wallet = 5_000;
    b.usd.wallet = 300;
    expect(applyAction(w, a.id, { type: "bid_auction", usd: 1_500 })).toEqual({ ok: false, reason: "the auction's limit is $1,000 per person" });
    expect(applyAction(w, a.id, { type: "bid_auction", usd: 600 })).toEqual({ ok: true });
    expect(applyAction(w, a.id, { type: "bid_auction", usd: 400 })).toEqual({ ok: true });
    expect(applyAction(w, a.id, { type: "bid_auction", usd: 1 })).toEqual({ ok: false, reason: "the auction's limit is $1,000 per person" });
    expect(applyAction(w, b.id, { type: "bid_auction", usd: 400 })).toEqual({ ok: false, reason: "not enough dollars" });
    expect(applyAction(w, b.id, { type: "bid_auction", usd: 300 })).toEqual({ ok: true });
    expect(a.usd.wallet).toBe(4_000);
    expect(b.usd.wallet).toBe(0);
    a.milesTotal = 1_000;
    launchToken(w);
    const seedUsd = au.token.launch.seedUsd;
    const r = w.token.auction!;
    expect(r).toMatchObject({ usd: 1_300, fd: 1_000_000, bidders: 2, treasuryUsd: 0 });
    expect(r.priceUsd).toBeCloseTo(0.0013, 12);
    expect(w.token.launchPriceUsd).toBeCloseTo(0.0013, 12);
    expect(w.token.floorUsd).toBe(0);
    expect(fdPriceUsd(w)).toBeCloseTo(0.0013, 9);
    expect(w.token.poolUsd).toBeCloseTo(seedUsd + 1_300, 6);
    expect(w.token.treasury.seedUsd).toBeCloseTo(seedUsd + 1_300, 6);
    expect(w.ledger.balance(EXCHANGE_ACCOUNT)).toBeCloseTo((seedUsd + 1_300) / 0.0013, 0); // to the cent
    const got = (id: number) => w.ledger.entries.filter((e) => e.ref === `auction:${id}`).reduce((s, e) => s + e.amount, 0);
    expect(got(a.id)).toBeCloseTo(1_000_000 * (1_000 / 1_300), 1);
    expect(got(b.id)).toBeCloseTo(1_000_000 * (300 / 1_300), 1);
    expect(a.usd.in).toBe(1_000);
    expect(w.token.auctionBids).toEqual([]);
    expect(applyAction(w, b.id, { type: "bid_auction", usd: 10 })).toEqual({ ok: false, reason: "the auction closed at launch" });
    w.ledger.assertBalanced();
  });

  it("the reserve price: thin bids sell fewer FD at the reserve, and the pool opens there; the treasury keeps its share of the dollars", () => {
    const au = tokenOn({ launch: { ...calm.token.launch, auction: { enabled: true, trancheFd: 1_000_000, capUsd: 1_000, reservePriceUsd: 0.01, poolShare: 0.8 } } });
    const w = createWorld({ cfg: au, net, feeds: neutralFeeds, seed: 64, keepLedgerEntries: true });
    const a = carrier(w, "A");
    a.usd.wallet = 1_000;
    a.milesTotal = 1_000;
    expect(applyAction(w, a.id, { type: "bid_auction", usd: 1_000 })).toEqual({ ok: true });
    const t0 = w.token.treasury.usd;
    launchToken(w);
    const r = w.token.auction!;
    expect(r.priceUsd).toBe(0.01);
    expect(r.fd).toBeCloseTo(100_000, 6);
    expect(r.treasuryUsd).toBeCloseTo(200, 9);
    expect(w.token.treasury.usd - t0).toBeCloseTo(200, 9);
    expect(w.token.poolUsd).toBeCloseTo(au.token.launch.seedUsd + 800, 6);
    expect(fdPriceUsd(w)).toBeCloseTo(0.01, 9);
    w.ledger.assertBalanced();
  });

  it("with no bids the launch is the plain one", () => {
    const au = tokenOn({ launch: { ...calm.token.launch, auction: { ...calm.token.launch.auction, enabled: true } } });
    const w = createWorld({ cfg: au, net, feeds: neutralFeeds, seed: 67, keepLedgerEntries: true });
    const a = carrier(w, "A");
    fund(w, a.id, 100_000);
    a.milesTotal = 1_000;
    launchToken(w);
    expect(w.token.auction).toBeNull();
    expect(w.token.poolUsd).toBe(au.token.launch.seedUsd);
    expect(w.token.launch!.liquidityFd).toBeCloseTo(au.token.launch.poolDepthShareOfFloat * w.token.launch!.floatFd, 6);
    w.ledger.assertBalanced();
  });

  it("the launch fee: the pool charges its start fee both ways at launch, falling to the normal fees over its days; the size fee charges one big buy for its size", () => {
    const feed = tokenOn({ exchange: { ...calm.token.exchange, dailySellShareOfPool: 0, launchFee: { enabled: true, startPct: 0.5, days: 10, curve: "linear" }, sizeFee: { enabled: true, refUsd: 1_000, perRefPct: 0.1, maxPct: 0.5, days: 30 } } });
    const w = createWorld({ cfg: feed, net, feeds: neutralFeeds, seed: 65, keepLedgerEntries: true });
    const a = carrier(w, "A");
    fund(w, a.id, 100_000);
    a.milesTotal = 1_000;
    const k = feed.token.exchange;
    expect(launchFeeRate(w, k.buyFeePct)).toBe(0); // not launched
    expect(sizeFeeRate(w, 100_000)).toBe(0);
    launchToken(w);
    expect(launchFeeRate(w, k.buyFeePct)).toBeCloseTo(0.5, 12);
    expect(launchFeeRate(w, k.sellFeePct)).toBeCloseTo(0.5, 12);
    expect(buyFeeRate(w, 100)).toBeCloseTo(0.5, 12);
    expect(sizeFeeRate(w, 100)).toBe(0);
    expect(sizeFeeRate(w, 3_000)).toBeCloseTo(0.2, 12);
    expect(buyFeeRate(w, 3_000)).toBeCloseTo(0.7, 12);
    expect(sizeFeeRate(w, 100_000)).toBe(0.5);
    // A $3,000 buy on launch day: 70% of it is fees, to the treasury; 30% reaches the pool.
    a.usd.wallet = 3_000;
    const pool0 = w.token.poolUsd;
    const fee0 = w.token.treasury.feeUsd;
    const held0 = w.ledger.balance(companyAccount(a.id));
    expect(applyAction(w, a.id, { type: "buy_fd", usd: 3_000 })).toEqual({ ok: true });
    expect(w.token.poolUsd - pool0).toBeCloseTo(900, 6);
    expect(w.token.treasury.feeUsd - fee0).toBeCloseTo(2_100, 6);
    expect(w.token.launchFee.buyUsd).toBeCloseTo(2_100 - 3_000 * k.buyFeePct, 6);
    expect(w.ledger.balance(companyAccount(a.id))).toBeGreaterThan(held0);
    // A sale on launch day pays the start fee, burned, bought FD or not.
    const burned = () => w.ledger.entries.filter((e) => e.to === "sink:exchange_fee").reduce((s, e) => s + e.amount, 0);
    const b0 = burned();
    const sold = Math.floor(sellableFd(w, a) / 2);
    expect(sold).toBeGreaterThan(100);
    expect(applyAction(w, a.id, { type: "sell_fd", fd: sold })).toEqual({ ok: true });
    expect(burned() - b0).toBeCloseTo(sold * 0.5, 0);
    expect(w.token.launchFee.sellFd).toBeGreaterThan(sold * 0.2); // what the normal fee would not have taken
    // Half way through its days: half way down the line to the normal fees; the size fee whole.
    w.t += 5 * w.cfg.time.gameMinutesPerDay;
    expect(launchFeeRate(w, k.buyFeePct)).toBeCloseTo(0.5 - (0.5 - k.buyFeePct) / 2, 12);
    expect(launchFeeRate(w, k.sellFeePct)).toBeCloseTo(0.5 - (0.5 - k.sellFeePct) / 2, 12);
    expect(buyFeeRate(w, 3_000)).toBeCloseTo(0.5 - (0.5 - k.buyFeePct) / 2 + 0.2, 12);
    // After its days the normal fees stand; the size fee until its own days are over.
    w.t += 5 * w.cfg.time.gameMinutesPerDay;
    expect(launchFeeRate(w, k.buyFeePct)).toBe(0);
    expect(buyFeeRate(w, 100)).toBe(k.buyFeePct);
    expect(buyFeeRate(w, 3_000)).toBeCloseTo(k.buyFeePct + 0.2, 12);
    w.t += 20 * w.cfg.time.gameMinutesPerDay;
    expect(buyFeeRate(w, 3_000)).toBe(k.buyFeePct);
    w.ledger.assertBalanced();
    // The exponential curve: a constant factor a day from the start fee down to the normal fee.
    const w2 = createWorld({ cfg: { ...feed, token: { ...feed.token, exchange: { ...feed.token.exchange, launchFee: { ...feed.token.exchange.launchFee, curve: "exponential" } } } }, net, feeds: neutralFeeds, seed: 66 });
    carrier(w2, "A");
    launchToken(w2);
    expect(launchFeeRate(w2, 0.01)).toBeCloseTo(0.5, 9);
    w2.t += 5 * w2.cfg.time.gameMinutesPerDay;
    expect(launchFeeRate(w2, 0.01)).toBeCloseTo(0.01 * Math.sqrt(50), 6);
    w2.t += 5 * w2.cfg.time.gameMinutesPerDay;
    expect(launchFeeRate(w2, 0.01)).toBe(0);
  });
});

describe("the airdrop paid locked at the TGE, sticky locks and the bridge (Jeff, 2026-11-01)", () => {
  const base = (over: Partial<EconomyConfig["token"]>): EconomyConfig => ({ ...calm, seasonClose: { ...calm.seasonClose, enabled: false }, token: { ...calm.token, enabled: true, ...over } });

  it("pays the whole allocation at launch, 1% free and the rest spend-only; a milestone unlocks what's still there; locked FD travels locked; the deadline burns the rest", () => {
    const cfg2 = base({ airdrop: { ...calm.token.airdrop, logbook: { ...calm.token.airdrop.logbook, enabled: true, paidLocked: true } } });
    const w = createWorld({ cfg: cfg2, net, feeds: neutralFeeds, seed: 69, keepLedgerEntries: true });
    const a = carrier(w, "A");
    const b = carrier(w, "B");
    fund(w, a.id, 100_000);
    a.milesTotal = 3_000;
    launchToken(w);
    const k = cfg2.token.airdrop.logbook;
    const acct = companyAccount(a.id);
    const total = a.airdrop!.totalFd;
    expect(total).toBeGreaterThan(0);
    // The whole share is in the account at once; the working capital kept and the locked part are spend-only.
    expect(w.token.airdrop.mintedFd).toBeCloseTo(total, 2);
    expect(a.airdrop!.lockedFd).toBeCloseTo(total * (1 - k.atLaunch), 2);
    expect(sellableFd(w, a)).toBeCloseTo(total * k.atLaunch, 2);
    expect(w.ledger.locked(acct)).toBeGreaterThanOrEqual(total * (1 - k.atLaunch) - 0.01);
    // A milestone unlocks its share for withdrawal; nothing is minted.
    const cat = Object.fromEntries(logbookCatalogue(w, "carrier").map((m) => [m.id, m.share]));
    const minted = w.token.airdrop.mintedFd;
    a.loadsThisWeek = 30;
    weeklyToken(w);
    expect(a.airdrop!.logbook!.done).toEqual(["haul25"]);
    expect(w.token.airdrop.mintedFd).toBe(minted);
    expect(sellableFd(w, a)).toBeCloseTo(total * (k.atLaunch + cat.haul25!), 1);
    expect(a.airdrop!.lockedFd).toBeCloseTo(total * (1 - k.atLaunch - cat.haul25!), 1);
    // Spending draws on the locked FD first; a payment to another player carries the lock with it.
    const lockedBefore = w.ledger.locked(acct);
    w.ledger.post(w.t, acct, "sink:fuel", 1_000, `fuel:${a.id}`);
    expect(w.ledger.locked(acct)).toBeCloseTo(lockedBefore - 1_000, 2);
    const bAcct = companyAccount(b.id);
    const bLocked = w.ledger.locked(bAcct);
    const bFree = w.ledger.free(bAcct);
    expect(w.ledger.post(w.t, acct, bAcct, 2_000, "lease:week:test")).toBeCloseTo(2_000, 6);
    expect(w.ledger.locked(bAcct)).toBeCloseTo(bLocked + 2_000, 2);
    expect(w.ledger.free(bAcct)).toBeCloseTo(bFree, 2);
    expect(() => w.ledger.post(w.t, acct, bAcct, w.ledger.free(acct) + 1, "test", "freeOnly")).toThrow();
    // A withdrawal takes free FD only.
    expect(applyAction(w, a.id, { type: "sell_fd", fd: sellableFd(w, a) + 10 }).ok).toBe(false);
    // At the deadline what is still locked and unspent burns; what was spent out of it is simply gone.
    const forfeits = () => w.ledger.entries.filter((e) => e.to === "sink:airdrop_forfeit").reduce((s, e) => s + e.amount, 0);
    const f0 = forfeits();
    w.t = a.airdrop!.logbook!.deadlineDay * w.cfg.time.gameMinutesPerDay;
    weeklyToken(w);
    expect(a.airdrop!.logbook!.closed).toBe(true);
    const burned = forfeits() - f0;
    expect(burned).toBeGreaterThan(0);
    expect(burned).toBeLessThanOrEqual(total * (1 - k.atLaunch - cat.haul25!) + 0.01);
    expect(a.airdrop!.lockedFd).toBeCloseTo(0, 1);
    expect(w.token.airdrop.mintedFd).toBe(minted);
    w.ledger.assertBalanced();
  });

  it("the bridge: a sale is a withdrawal that waits out the timer, then clears through the exchange's rules under the daily cap; a wallet outside the game meets the pool at once", () => {
    const cfg2 = base({ bridge: { ...calm.token.bridge, enabled: true, delayDays: { start: 4, end: 2, overDays: 100 }, dailyOutflowShareOfPool: 0.02 }, exchange: { ...calm.token.exchange, dailySellShareOfPool: 0 } });
    const w = createWorld({ cfg: cfg2, net, feeds: neutralFeeds, seed: 70, keepLedgerEntries: true });
    const a = carrier(w, "A");
    const h = carrier(w, "H");
    fund(w, a.id, 100_000);
    a.milesTotal = 3_000;
    h.milesTotal = 3_000;
    launchToken(w);
    const free0 = sellableFd(w, a);
    expect(free0).toBeGreaterThan(1_000);
    const want = Math.floor(free0 / 2);
    expect(applyAction(w, a.id, { type: "sell_fd", fd: want })).toEqual({ ok: true });
    expect(a.usd.out).toBe(0);
    expect(w.ledger.balance(bridgeAccount(a.id))).toBeCloseTo(want, 2);
    expect(sellableFd(w, a)).toBeCloseTo(free0 - want, 2);
    expect(a.withdrawals).toEqual([{ fd: want, day: w.token.launchDay! }]);
    expect(w.token.bridge.requestedFd).toBeCloseTo(want, 6);
    // The timer: four days at launch, two once its days have run.
    expect(bridgeDelayDays(w, w.token.launchDay!)).toBe(4);
    expect(bridgeDelayDays(w, w.token.launchDay! + 100)).toBe(2);
    dailyBridge(w);
    expect(a.usd.out).toBe(0);
    w.t += 4 * w.cfg.time.gameMinutesPerDay;
    const pool = w.ledger.balance(EXCHANGE_ACCOUNT);
    dailyBridge(w);
    // Cleared as far as the day's cap allows: at most 2% of the pool's FD a day for the whole game; the rest waits.
    const cap = 0.02 * pool;
    const cleared = Math.min(want, cap);
    expect(w.token.bridge.clearedFd).toBeCloseTo(cleared, 1);
    expect(a.usd.out).toBeGreaterThan(0);
    expect(w.ledger.balance(bridgeAccount(a.id))).toBeCloseTo(want - cleared, 1);
    if (want > cap) {
      expect(a.withdrawals[0]!.fd).toBeCloseTo(want - cap, 1);
      expect(w.token.bridge.cappedDays).toBe(1);
      expect(w.token.bridge.cappedFd).toBeCloseTo(want - cap, 1);
    } else expect(a.withdrawals).toEqual([]);
    // A wallet outside the game: no bridge, the pool alone.
    h.onChain = true;
    const hf = sellableFd(w, h);
    expect(hf).toBeGreaterThan(0);
    expect(applyAction(w, h.id, { type: "sell_fd", fd: hf })).toEqual({ ok: true });
    expect(h.usd.out).toBeGreaterThan(0);
    expect(h.withdrawals).toEqual([]);
    // A change of mind: what waits comes back, less the cancel burn.
    const left = w.ledger.balance(bridgeAccount(a.id));
    const free1 = sellableFd(w, a);
    const burned = () => w.ledger.entries.filter((e) => e.to === "sink:exchange_fee" && e.ref.startsWith("bridge:cancel")).reduce((s, e) => s + e.amount, 0);
    if (left > 1) {
      expect(applyAction(w, a.id, { type: "cancel_withdrawal" })).toEqual({ ok: true });
      expect(a.withdrawals).toEqual([]);
      expect(w.ledger.balance(bridgeAccount(a.id))).toBeCloseTo(0, 2);
      expect(burned()).toBeCloseTo(Math.floor(left * cfg2.token.bridge.cancelBurn * 100) / 100, 2);
      expect(sellableFd(w, a) - free1).toBeCloseTo(left - burned(), 1);
    }
    expect(applyAction(w, a.id, { type: "cancel_withdrawal" })).toEqual({ ok: false, reason: "no withdrawals are waiting" });
    w.ledger.assertBalanced();
  });

  it("assets remember their locked basis: a rig bought with spend-only FD sells for spend-only FD; in the farming season a rig sells for dollars held for the pool", () => {
    const cfg2 = base({ airdrop: { ...calm.token.airdrop, logbook: { ...calm.token.airdrop.logbook, enabled: true, paidLocked: true } } });
    const w = createWorld({ cfg: cfg2, net, feeds: neutralFeeds, seed: 71, keepLedgerEntries: true });
    const a = carrier(w, "A");
    const b = carrier(w, "B");
    a.milesTotal = 3_000;
    launchToken(w);
    fund(w, b.id, 200_000);
    const acct = companyAccount(a.id);
    const locked0 = w.ledger.locked(acct);
    expect(locked0).toBeGreaterThan(20_000);
    expect(applyAction(w, a.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false })).toEqual({ ok: true });
    const order = w.orders.find((o) => o.companyId === a.id)!;
    expect(order.lockedPaidFd).toBeGreaterThan(0);
    expect(w.ledger.locked(acct)).toBeCloseTo(locked0 - order.lockedPaidFd!, 1);
    w.t = (order.dueDay + 1) * w.cfg.time.gameMinutesPerDay;
    deliverOrders(w);
    const truck = w.trucksByCompany.get(a.id)!.find((t) => (t.lockedBasisFd ?? 0) > 0)!;
    expect(truck).toBeTruthy();
    expect(truck.lockedBasisFd).toBeCloseTo(order.lockedPaidFd!, 6);
    // Sold to B on the used market: A's proceeds are locked up to the basis; the truck's basis is now B's locked payment.
    expect(applyAction(w, a.id, { type: "list_truck", truckId: truck.id, askFd: 10_000, floorFd: 8_000, stepFd: 500 })).toEqual({ ok: true });
    const listing = w.listings.find((l) => l.truckId === truck.id && l.status === "open")!;
    const basis = truck.lockedBasisFd!;
    const bLocked = w.ledger.locked(companyAccount(b.id));
    const free0 = w.ledger.free(acct);
    const lockedBefore = w.ledger.locked(acct);
    expect(applyAction(w, b.id, { type: "buy_listing", listingId: listing.id })).toEqual({ ok: true });
    const netFd = 10_000 * (1 - w.cfg.usedMarket.feePct);
    expect(w.ledger.locked(acct) - lockedBefore).toBeCloseTo(Math.min(netFd, basis), 1);
    expect(w.ledger.free(acct) - free0).toBeCloseTo(netFd - Math.min(netFd, basis), 1);
    expect(truck.lockedBasisFd).toBeCloseTo(Math.min(10_000, bLocked), 1);
    w.ledger.assertBalanced();
    // The farming season's dollar window: before launch, a paying company buys a rig for dollars, held for the pool.
    const beta = { ...cfg2, token: { ...cfg2.token, betaYears: 10, catalogue: { ...cfg2.token.catalogue, usdWindow: { ...cfg2.token.catalogue.usdWindow, assets: { enabled: true, capUsdPerMc: null } } } } };
    const w2 = createWorld({ cfg: beta, net, feeds: neutralFeeds, seed: 72 });
    const d = carrier(w2, "D");
    d.usd.wallet = 5_000;
    const priceFd = dealerPrice(w2, { tier: "workhorse", trailer: "van" });
    const usd = priceFd * beta.token.catalogue.usdWindow.referencePriceUsd * beta.token.catalogue.usdWindow.premium;
    const bal = w2.ledger.balance(companyAccount(d.id));
    expect(applyAction(w2, d.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false, pay: "usd" })).toEqual({ ok: true });
    expect(d.usd.wallet).toBeCloseTo(5_000 - usd, 6);
    expect(d.usdSpentBetaAssets).toBeCloseTo(usd, 6);
    expect(w2.token.treasury.seedEscrowUsd).toBeCloseTo(usd, 6);
    expect(w2.ledger.balance(companyAccount(d.id))).toBeCloseTo(bal, 2);
    expect(w2.orders.find((o) => o.companyId === d.id)!.lockedPaidFd).toBe(0);
    d.usd.wallet = 1;
    expect(applyAction(w2, d.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false, pay: "usd" })).toEqual({ ok: false, reason: "not enough dollars" });
  });
});

describe("the Back Lot (2026-11-01): the stake behind the hire, one crew a company, fences and chop shops, bounties, the fence's share by commodity, the take spend-only", () => {
  const lot: EconomyConfig = {
    ...calm,
    businesses: { ...calm.businesses, enabled: true },
    robbery: { ...calm.robbery, enabled: true, protectDays: 0, odds: 10, maxOdds: 1, rigShare: 1, realStake: true, oneCrewPerVictim: true, takeLocked: true, fenceByCommodityOn: true, npcFenceShare: 0.6, backLot: { ...calm.robbery.backLot, enabled: true }, bounty: { ...calm.robbery.bounty, enabled: true } },
  };

  it("a hire locks its stake, one crew on a company at a time, only an operating company hires; a hit pays the victim's deductibles from the stake and the rest comes back", () => {
    const w = createWorld({ cfg: lot, net, feeds: neutralFeeds, seed: 94, keepLedgerEntries: true });
    const hirer = carrier(w, "Hirer");
    const victim = carrier(w, "Victim");
    addTruck(w, hirer, "owned", "workhorse", "van");
    const target = addTruck(w, victim, "owned", "workhorse", "van");
    const other = addTruck(w, victim, "owned", "workhorse", "van");
    fund(w, hirer.id, 200_000);
    const k = lot.robbery;
    const fee = crewFeeFd(w, target);
    const stake = k.stakeCover * (k.rigFenceShare * truckValue(w, target));
    const before = w.ledger.balance(companyAccount(hirer.id));
    expect(applyAction(w, hirer.id, { type: "hire_crew", truckId: target.id })).toEqual({ ok: true });
    const job = crewOn(w, target.id)!;
    expect(job.stakeFd).toBeCloseTo(stake, 2);
    expect(w.ledger.balance(crewStakeAccount(job.id))).toBeCloseTo(stake, 2);
    expect(before - w.ledger.balance(companyAccount(hirer.id))).toBeCloseTo(fee + stake, 2);
    expect(applyAction(w, hirer.id, { type: "hire_crew", truckId: other.id })).toEqual({ ok: false, reason: "a crew is already on that company" });
    expect(notoriety(w, hirer)).toBe(1);
    // A wallet outside the game can't hire.
    const wallet = carrier(w, "Wallet");
    wallet.role = "holder";
    fund(w, wallet.id, 200_000);
    expect(applyAction(w, wallet.id, { type: "hire_crew", truckId: other.id })).toEqual({ ok: false, reason: "only an operating company can hire crews" });
    // The hit: the rig goes; the victim's physical-damage deductible comes out of the stake first, the rest back to the hirer; the take is spend-only.
    const value = truckValue(w, target);
    const victimBefore = w.ledger.balance(companyAccount(victim.id));
    const hirerBefore = w.ledger.balance(companyAccount(hirer.id));
    const hirerLocked = w.ledger.locked(companyAccount(hirer.id));
    crewStrike(w, target, victim, "shoulder", 3);
    expect(job.status).toBe("hit");
    const deductible = Math.min(value, lot.assets.physicalDamage.deductibleFd);
    expect(w.robbery.stats.victimsPaidFd).toBeCloseTo(Math.min(stake, deductible), 2);
    expect(w.ledger.balance(crewStakeAccount(job.id))).toBeCloseTo(0, 2);
    // No player's chop shop: the reserve's fence pays its share of the washed take.
    const take = k.npcFenceShare * k.rigFenceShare * value * (1 - k.washFee);
    expect(w.ledger.balance(companyAccount(hirer.id)) - hirerBefore).toBeCloseTo(take + (stake - Math.min(stake, deductible)), 1);
    expect(w.ledger.locked(companyAccount(hirer.id)) - hirerLocked).toBeCloseTo(take, 1);
    expect(w.ledger.balance(companyAccount(victim.id)) - victimBefore).toBeGreaterThan(0); // the deductible back, and the insurer's payout
    w.ledger.assertBalanced();
  });

  it("a fence and a chop shop buy what a crew takes and resell it a week later; a bounty on the victim pays the hirer; the fence's share follows the commodity", () => {
    const w = createWorld({ cfg: lot, net, feeds: neutralFeeds, seed: 95, keepLedgerEntries: true });
    const hirer = carrier(w, "Hirer");
    const victim = carrier(w, "Victim");
    const owner = carrier(w, "Owner");
    const avenger = carrier(w, "Avenger");
    addTruck(w, hirer, "owned", "workhorse", "van");
    const target = addTruck(w, victim, "owned", "workhorse", "van");
    fund(w, hirer.id, 300_000);
    fund(w, owner.id, 1_000_000);
    fund(w, avenger.id, 100_000);
    const hubId = w.net.hubs[target.hub]!.id;
    expect(applyAction(w, owner.id, { type: "buy_business", kind: "fence", hubId })).toEqual({ ok: true });
    expect(applyAction(w, owner.id, { type: "buy_business", kind: "chopShop", hubId })).toEqual({ ok: true });
    const shops = w.businesses.filter((b) => b.ownerId === owner.id);
    expect(shops.map((b) => b.kind)).toEqual(["fence", "chopShop"]);
    // A bounty on the victim, from a third company: held in escrow, on Channel 19.
    const k = lot.robbery;
    expect(applyAction(w, avenger.id, { type: "post_bounty", targetId: victim.id, fd: 500 })).toEqual({ ok: false, reason: `a bounty is at least ${k.bounty.minFd.toLocaleString("en-US")} FD` });
    expect(applyAction(w, avenger.id, { type: "post_bounty", targetId: victim.id, fd: 5_000 })).toEqual({ ok: true });
    expect(w.ledger.balance(bountyAccount(1))).toBeCloseTo(5_000, 2);
    expect(w.robbery.feed.at(-1)!.kind).toBe("bounty");
    // The fence's share by commodity.
    expect(fenceShareOf(w, undefined)).toBe(k.fenceShare);
    expect(applyAction(w, hirer.id, { type: "hire_crew", truckId: target.id })).toEqual({ ok: true });
    const job = crewOn(w, target.id)!;
    const value = truckValue(w, target);
    const ownerBefore = w.ledger.balance(companyAccount(owner.id));
    const hirerBefore = w.ledger.balance(companyAccount(hirer.id));
    crewStrike(w, target, victim, "shoulder", 3);
    expect(job.status).toBe("hit");
    // The chop shop paid the rig's share (washed on the hirer's end), and the bounty went to the hirer.
    const share = k.rigFenceShare * value;
    expect(ownerBefore - w.ledger.balance(companyAccount(owner.id))).toBeCloseTo(share, 1);
    expect(w.robbery.stats.chopPaidFd).toBeCloseTo(share * (1 - k.washFee), 1);
    expect(w.robbery.stats.bountiesPaidFd).toBeCloseTo(5_000, 2);
    expect(w.ledger.balance(bountyAccount(1))).toBeCloseTo(0, 2);
    expect(w.ledger.balance(companyAccount(hirer.id)) - hirerBefore).toBeCloseTo(share * (1 - k.washFee) + 5_000 + (job.stakeFd ?? 0) - Math.min(job.stakeFd ?? 0, Math.min(value, lot.assets.physicalDamage.deductibleFd)), 1);
    expect(w.robbery.resales).toHaveLength(1);
    expect(w.robbery.resales[0]!.fd).toBeCloseTo(value * k.backLot.chopPartsYield, 1);
    // A week on, the parts sell: the shop's income, a faucet.
    const soldBefore = w.ledger.balance(companyAccount(owner.id));
    w.t += (k.backLot.resaleDays + 1) * w.cfg.time.gameMinutesPerDay;
    runDays(w, 1);
    expect(w.ledger.balance(companyAccount(owner.id)) - soldBefore).toBeGreaterThan(value * k.backLot.chopPartsYield * 0.9);
    expect(w.robbery.stats.resaleFd).toBeCloseTo(value * k.backLot.chopPartsYield, 1);
    w.ledger.assertBalanced();
  });

  it("the logbook's shop item brings a milestone forward, once, for a share of the allocation", () => {
    const boosted: EconomyConfig = { ...calm, seasonClose: { ...calm.seasonClose, enabled: false }, token: { ...calm.token, enabled: true, airdrop: { ...calm.token.airdrop, logbook: { ...calm.token.airdrop.logbook, enabled: true, boost: { ...calm.token.airdrop.logbook.boost, enabled: true } } } } };
    const w = createWorld({ cfg: boosted, net, feeds: neutralFeeds, seed: 96, keepLedgerEntries: true });
    const a = carrier(w, "A");
    fund(w, a.id, 100_000);
    a.milesTotal = 3_000;
    launchToken(w);
    fund(w, a.id, 50_000);
    const k = boosted.token.airdrop.logbook;
    const lb = a.airdrop!.logbook!;
    const price = Math.max(k.boost.minFd, lb.allocationFd * k.boost.share);
    expect(applyAction(w, a.id, { type: "buy_logbook_boost", milestone: "truck1" })).toEqual({ ok: false, reason: "that milestone can't be made smaller" });
    const before = w.ledger.balance(companyAccount(a.id));
    expect(applyAction(w, a.id, { type: "buy_logbook_boost", milestone: "haul25" })).toEqual({ ok: true });
    expect(before - w.ledger.balance(companyAccount(a.id))).toBeCloseTo(price, 2);
    expect(applyAction(w, a.id, { type: "buy_logbook_boost", milestone: "haul25" })).toEqual({ ok: false, reason: "already made smaller" });
    // 19 loads reach a milestone that asked 25.
    a.loadsThisWeek = 19;
    weeklyToken(w);
    expect(lb.done).toEqual(["haul25"]);
    expect(applyAction(w, a.id, { type: "buy_logbook_boost", milestone: "haul25" })).toEqual({ ok: false, reason: "already reached" });
    w.ledger.assertBalanced();
  });
});

describe("the team allocation and the real-time linear vest; the dollar window for facilities (2026-11-01)", () => {
  it("vests the team's allocation, not the treasury's, a real week at a time, linearly, with no price floor", () => {
    const cfg2: EconomyConfig = {
      ...calm,
      seasonClose: { ...calm.seasonClose, enabled: false },
      token: {
        ...calm.token,
        enabled: true,
        circular: { ...calm.token.circular, enabled: true, shares: { ...calm.token.circular.shares, dev: 0.1 } },
        treasury: { ...calm.token.treasury, vest: { cliffWeeks: 1, perWeekShare: 0.1, priceFloor: false, realTime: true, linear: true } },
      },
    };
    const w = createWorld({ cfg: cfg2, net, feeds: neutralFeeds, seed: 97 });
    const a = carrier(w, "A");
    fund(w, a.id, 50_000);
    a.milesTotal = 1_000;
    const devFd = cfg2.token.circular.capFd * 0.1;
    expect(w.ledger.balance("alloc:dev")).toBeCloseTo(devFd, 2);
    launchToken(w);
    expect(w.token.treasury.vestBaseFd).toBeCloseTo(devFd, 2);
    const treasury = w.ledger.balance("alloc:treasury");
    weeklyVest(w); // inside the cliff (a real week is 28 game days): nothing
    expect(w.token.treasury.vestedFd).toBe(0);
    w.t += 28 * w.cfg.time.gameMinutesPerDay;
    for (let i = 0; i < 7; i++) w.token.priceHistory.push(w.token.launchPriceUsd / 2); // below launch: no floor, it sells anyway
    weeklyVest(w);
    // A game week's part of the real week's share of the allocation at launch: 10% × 7/28.
    expect(w.token.treasury.vestedFd).toBeCloseTo(devFd * 0.1 * (7 / 28), 2);
    expect(w.ledger.balance("alloc:dev")).toBeCloseTo(devFd - w.token.treasury.vestedFd, 2);
    expect(w.ledger.balance("alloc:treasury")).toBeCloseTo(treasury, 2);
    expect(w.token.treasury.devUsd).toBeGreaterThan(0);
    w.ledger.assertBalanced();
  });

  it("a facility and a business sell for dollars in the farming season, every dollar held for the pool", () => {
    const beta: EconomyConfig = {
      ...calm,
      businesses: { ...calm.businesses, enabled: true },
      token: { ...calm.token, enabled: true, betaYears: 10, catalogue: { ...calm.token.catalogue, usdWindow: { ...calm.token.catalogue.usdWindow, assets: { enabled: true, capUsdPerMc: null } } } },
    };
    const w = createWorld({ cfg: beta, net, feeds: neutralFeeds, seed: 98, keepLedgerEntries: true });
    const c = carrier(w, "C");
    fund(w, c.id, 100_000);
    c.usd.wallet = 20_000;
    const uw = beta.token.catalogue.usdWindow;
    const hubId = w.net.hubs[c.homeHub]!.id;
    const fPrice = beta.facilities.types.warehouse.priceFd;
    const bal0 = w.ledger.balance(companyAccount(c.id));
    expect(applyAction(w, c.id, { type: "buy_facility", facility: "warehouse", hubId, pay: "usd" })).toEqual({ ok: true });
    expect(w.token.treasury.seedEscrowUsd).toBeCloseTo(fPrice * uw.referencePriceUsd * uw.premium, 6);
    expect(w.ledger.balance(companyAccount(c.id))).toBeCloseTo(bal0, 2);
    const bPrice = beta.businesses.kinds.shop.priceFd;
    const esc = w.token.treasury.seedEscrowUsd;
    expect(applyAction(w, c.id, { type: "buy_business", kind: "shop", hubId, pay: "usd" })).toEqual({ ok: true });
    expect(w.token.treasury.seedEscrowUsd - esc).toBeCloseTo(bPrice * uw.referencePriceUsd * uw.premium, 6);
    // Only the bond left the account, in FD.
    expect(bal0 - w.ledger.balance(companyAccount(c.id))).toBeCloseTo(beta.businesses.kinds.shop.bondFd, 2);
    expect(w.businesses.at(-1)!.lockedBasisFd).toBe(0);
    w.ledger.assertBalanced();
  });
});

describe("the logbook (Jeff, 2026-10-31): 1% at launch, the rest only for milestones", () => {
  const book: EconomyConfig = {
    ...calm,
    seasonClose: { ...calm.seasonClose, enabled: false },
    token: { ...calm.token, enabled: true, airdrop: { ...calm.token.airdrop, logbook: { ...calm.token.airdrop.logbook, enabled: true } } },
  };

  it("pays 1% at launch; milestones unlock their shares; no early claim; a criminal one waits out an open case; a conviction forfeits the rest; the deadline loses it", () => {
    const w = createWorld({ cfg: book, net, feeds: neutralFeeds, seed: 61, keepLedgerEntries: true });
    const a = carrier(w, "A");
    const b = carrier(w, "B");
    fund(w, a.id, 100_000);
    fund(w, b.id, 100_000);
    a.milesTotal = 3_000;
    b.milesTotal = 3_000;
    launchToken(w);
    const k = book.token.airdrop.logbook;
    const total = a.airdrop!.totalFd;
    expect(total).toBeGreaterThan(0);
    expect(a.airdrop!.unlockedFd).toBeCloseTo(total * k.atLaunch, 6);
    expect(a.airdrop!.weeksLeft).toBe(0);
    expect(a.airdrop!.logbook!.deadlineDay).toBe(w.token.launchDay! + k.deadlineDays);
    expect(applyAction(w, a.id, { type: "claim_airdrop_now" })).toEqual({ ok: false, reason: "the Logbook unlocks your airdrop: you can't claim it early" });
    // A quiet week unlocks nothing; 30 loads handled reach the first milestone, and its share is paid.
    const cat = Object.fromEntries(logbookCatalogue(w, "carrier").map((m) => [m.id, m.share]));
    const honest = logbookCatalogue(w, "carrier").filter((m) => m.path === "honest");
    expect(honest.reduce((s, m) => s + m.share, 0)).toBeCloseTo(1 - k.atLaunch, 9);
    weeklyToken(w);
    expect(a.airdrop!.unlockedFd).toBeCloseTo(total * k.atLaunch, 6);
    a.loadsThisWeek = 30;
    weeklyToken(w);
    expect(a.airdrop!.logbook!.done).toEqual(["haul25"]);
    expect(a.airdrop!.unlockedFd).toBeCloseTo(total * (k.atLaunch + cat.haul25!), 6);
    expect(w.token.airdrop.logbook!.reached.haul25).toBe(1);
    // B's case gone cold counts on the criminal path, but not while another case is open.
    b.airdrop!.logbook!.coldCases = 1;
    const today = w.token.launchDay!;
    w.cases.push({ id: 1, kind: "doubleBroker", companyId: b.id, victimId: 0, loadId: 1, resolveDay: today + 30, caught: false, amountFd: 0, lossFd: 0, escrowFd: 0, truckId: 0, driverId: 0, unpaidCarrierId: 0 });
    weeklyToken(w);
    expect(b.airdrop!.logbook!.done).toEqual([]);
    w.cases[0]!.resolveDay = today;
    weeklyToken(w);
    expect(b.airdrop!.logbook!.done).toEqual(["coldCase"]);
    expect(b.airdrop!.unlockedFd).toBeCloseTo(total * (k.atLaunch + cat.coldCase!), 6);
    expect(cat.coldCase!).toBeLessThan(k.criminalShare);
    // A conviction forfeits whatever B still has locked.
    convictionForfeit(w, b);
    expect(b.airdrop!.logbook!.closed).toBe(true);
    expect(b.airdrop!.forfeitedFd).toBeCloseTo(total - b.airdrop!.unlockedFd, 6);
    expect(w.token.airdrop.logbook!.convictedFd).toBeCloseTo(b.airdrop!.forfeitedFd, 6);
    // Past the deadline what A still has locked is never minted.
    const minted = w.token.airdrop.mintedFd;
    w.t = a.airdrop!.logbook!.deadlineDay * w.cfg.time.gameMinutesPerDay;
    a.loadsThisWeek = 500;
    weeklyToken(w);
    expect(a.airdrop!.logbook!.closed).toBe(true);
    expect(w.token.airdrop.mintedFd).toBe(minted);
    expect(w.token.airdrop.logbook!.lostFd).toBeCloseTo(total * (1 - k.atLaunch - cat.haul25!), 6);
    w.ledger.assertBalanced();
  });

  it("keeps one book: a later season's share joins it, the milestones already reached paying their shares at once", () => {
    const w = createWorld({ cfg: book, net, feeds: neutralFeeds, seed: 63, keepLedgerEntries: true });
    const a = carrier(w, "A");
    fund(w, a.id, 100_000);
    a.milesTotal = 3_000;
    launchToken(w);
    const k = book.token.airdrop.logbook;
    const first = a.airdrop!.totalFd;
    a.loadsThisWeek = 30;
    weeklyToken(w);
    const cat = Object.fromEntries(logbookCatalogue(w, "carrier").map((m) => [m.id, m.share]));
    const before = a.airdrop!.unlockedFd;
    const lb = a.airdrop!.logbook!;
    a.milesTotal += 5_000;
    a.operating.revenueFd += 50_000;
    for (let i = 0; i < 10; i++) w.token.priceHistory.push(w.token.launchPriceUsd);
    w.t = 100 * w.cfg.time.gameMinutesPerDay;
    seasonAirdrop(w);
    expect(a.airdrop!.logbook).toBe(lb); // the same book
    const share = a.airdrop!.totalFd - first;
    expect(share).toBeGreaterThan(0);
    expect(lb.allocationFd).toBeCloseTo(first + share, 6);
    expect(lb.done).toEqual(["haul25"]);
    expect(lb.deadlineDay).toBe(100 + k.deadlineDays);
    expect(a.airdrop!.unlockedFd - before).toBeCloseTo(share * (k.atLaunch + cat.haul25!), 6);
    w.ledger.assertBalanced();
  });

  it("replays exactly from the seed with the logbook on, and the bots reach milestones", () => {
    const run = () => {
      const w = createWorld({ cfg: { ...book, token: { ...book.token, betaYears: 0.05 } }, net, feeds: { ...neutralFeeds, cycle: syntheticCassCycle({ seed: 62 }) }, seed: 62 });
      populate(w, { freeOwnerOperators: 30, fleets: 8, brokers: 3 });
      runDays(w, 75, ruleBotHook);
      return { supply: w.ledger.supply(), stats: w.token.airdrop.logbook, done: w.companies.map((c) => c.airdrop?.logbook?.done ?? []) };
    };
    const first = run();
    expect(first.stats).toBeDefined();
    expect(Object.keys(first.stats!.reached).length).toBeGreaterThan(0);
    expect(first.stats!.honestFd).toBeGreaterThan(0);
    expect(run()).toEqual(first);
  });
});

describe("the unlock ladder (Jeff, 2026-10-31): the game opens in layers after launch", () => {
  it("keeps businesses, re-brokering and crews closed after launch until each layer's day and metrics, then open for good; the beta is open", () => {
    const k0 = calm.unlockLadder;
    const ladder: EconomyConfig = {
      ...calm,
      seasonClose: { ...calm.seasonClose, enabled: false },
      businesses: { ...calm.businesses, enabled: true },
      robbery: { ...calm.robbery, enabled: true, protectDays: 0 },
      unlockLadder: { ...k0, enabled: true, layers: { ...k0.layers, robbery: { ...k0.layers.robbery, minPoolUsd: 1e12 } } },
      token: { ...calm.token, enabled: true },
    };
    const w = createWorld({ cfg: ladder, net, feeds: neutralFeeds, seed: 64 });
    const a = carrier(w, "A");
    fund(w, a.id, 100_000);
    a.milesTotal = 1_000;
    expect(layerOpen(w, "businesses")).toBe(true); // the beta is open
    launchToken(w);
    expect(layerOpen(w, "businesses")).toBe(false);
    expect(applyAction(w, a.id, { type: "buy_business", kind: "shop", hubId: "DAL" })).toEqual({ ok: false, reason: layerBlock(w, "businesses")! });
    const k = ladder.unlockLadder.layers;
    const at = (d: number) => (w.t = (w.token.launchDay! + d) * w.cfg.time.gameMinutesPerDay);
    at(k.businesses.afterDays - 1);
    dailyLadder(w);
    expect(layerOpen(w, "businesses")).toBe(false);
    at(k.businesses.afterDays);
    dailyLadder(w);
    expect(layerOpen(w, "businesses")).toBe(true);
    expect(layerOpen(w, "brokerage")).toBe(false);
    at(k.robbery.afterDays);
    dailyLadder(w);
    expect(layerOpen(w, "brokerage")).toBe(true);
    expect(layerOpen(w, "robbery")).toBe(false); // its pool-dollar bar isn't met yet
    w.token.poolUsd = 2e12;
    dailyLadder(w);
    expect(w.ladder.robbery).toBe(w.token.launchDay! + k.robbery.afterDays);
    w.token.poolUsd = 0;
    dailyLadder(w);
    expect(layerOpen(w, "robbery")).toBe(true); // once open, open for good
  });
});

describe("the NPC used lot (Jeff, 2026-10-31: used trucks at a quarter of new, older and riskier)", () => {
  it("sells a worn rig at its used value from the lot's stock, delivered as priced, and restocks weekly", () => {
    const k0 = calm.usedMarket.npcLot;
    const lotCfg: EconomyConfig = { ...calm, assets: { ...calm.assets, enabled: true }, usedMarket: { ...calm.usedMarket, npcLot: { ...k0, enabled: true, stock: 1, perWeek: 1 } } };
    const w = createWorld({ cfg: lotCfg, net, feeds: neutralFeeds, seed: 65, keepLedgerEntries: true });
    const c = carrier(w);
    fund(w, c.id, 500_000);
    const price = lotPrice(w, "workhorse", "van");
    const fresh = dealerPrice(w, { tier: "workhorse", trailer: "van" });
    expect(price / fresh).toBeGreaterThan(0.15);
    expect(price / fresh).toBeLessThan(0.35);
    const before = w.ledger.balance(companyAccount(c.id));
    expect(applyAction(w, c.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false, used: true })).toEqual({ ok: true });
    expect(before - w.ledger.balance(companyAccount(c.id))).toBeGreaterThanOrEqual(price - 0.01);
    expect(w.usedLot.stock).toBe(0);
    expect(applyAction(w, c.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false, used: true })).toEqual({ ok: false, reason: "the used lot is empty this week" });
    // Delivered like a new truck, as worn as it was priced: worth what the lot asks for one today.
    let t: Truck | undefined;
    for (let d = 0; d < 60 && !t; d++) {
      runDays(w, 1);
      t = w.trucksByCompany.get(c.id)!.find((x) => x.lease === "owned");
    }
    expect(t).toBeDefined();
    expect(t!.odometer).toBe(k0.odometer);
    expect(t!.milesSinceRebuild).toBe(k0.milesSinceRebuild);
    expect(truckValue(w, t!) / lotPrice(w, "workhorse", "van")).toBeCloseTo(1, 1); // no buying cheap to resell
    runDays(w, 7); // and the lot restocks weekly
    expect(w.usedLot.stock).toBe(1);
    expect(w.usedLot.sold).toBe(1);
    w.ledger.assertBalanced();
  });
});

describe("the lease deposit toward the first truck (2026-10-31, after v45)", () => {
  it("releases a free starter's lease deposit into the purchase that replaces the lease, when the switch is on", () => {
    const k0 = calm.freeEntry.leases.byValue;
    const attempt = (on: boolean) => {
      const cfg2: EconomyConfig = { ...calm, freeEntry: { ...calm.freeEntry, leases: { ...calm.freeEntry.leases, byValue: { ...k0, enabled: true, depositToPurchase: on } } } };
      const w = createWorld({ cfg: cfg2, net, feeds: neutralFeeds, seed: 66, keepLedgerEntries: true });
      const seller = carrier(w, "Seller");
      const truck = addTruck(w, seller, "owned", "workhorse", "van", false, { odometer: 400_000, milesSinceRebuild: 50_000, builtDay: -800 });
      const oo = carrier(w, "OO", true);
      const acct = companyAccount(oo.id);
      const npc = w.trucksByCompany.get(oo.id)!.find((t) => t.lease === "npc")!;
      // The lessor holds a whole 3,000 FD deposit; the starter has 4,000 FD of its own; the truck asks 6,000.
      fund(w, oo.id, 3_000);
      w.ledger.post(w.t, acct, "sink:lease_deposit", 3_000, "deposit:test");
      npc.depositFd = npc.depositDueFd = 3_000;
      const bal = w.ledger.balance(acct);
      if (bal > 4_000) w.ledger.post(w.t, acct, "sink:fines", bal - 4_000, "test");
      else fund(w, oo.id, 4_000 - bal);
      expect(applyAction(w, seller.id, { type: "list_truck", truckId: truck.id, askFd: 6_000, floorFd: 4_000, stepFd: 500 })).toEqual({ ok: true });
      return { w, oo, npc, acct, r: applyAction(w, oo.id, { type: "buy_listing", listingId: 1 }) };
    };
    const off = attempt(false);
    expect(off.r).toEqual({ ok: false, reason: "not enough FD" });
    expect(off.npc.depositFd).toBe(3_000);
    const on = attempt(true);
    expect(on.r).toEqual({ ok: true });
    expect(on.npc.depositFd).toBe(0);
    expect(on.w.ledger.balance(on.acct)).toBeCloseTo(4_000 + 3_000 - 6_000 - salesTaxOn(on.w, 6_000), 2);
    expect(on.oo.firstOwnedTruckDay).toBe(0);
    on.w.ledger.assertBalanced();
  });
});

describe("the early-sale tax on farmed FD only (proposal, 2026-10-31)", () => {
  it("charges FD a company bought, up to what it bought, the normal fee; the rest pays the early-sale tax", () => {
    const tax: EconomyConfig = {
      ...calm,
      seasonClose: { ...calm.seasonClose, enabled: false },
      token: { ...calm.token, enabled: true, exchange: { ...calm.token.exchange, dailySellShareOfPool: 0, launchTax: { ...calm.token.exchange.launchTax, enabled: true, boughtExempt: true } } },
    };
    const w = createWorld({ cfg: tax, net, feeds: neutralFeeds, seed: 67, keepLedgerEntries: true });
    const a = carrier(w, "A");
    fund(w, a.id, 100_000);
    a.milesTotal = 1_000;
    launchToken(w);
    const k = tax.token.exchange;
    a.usd.wallet = 1_000;
    const before = w.ledger.balance(companyAccount(a.id));
    expect(applyAction(w, a.id, { type: "buy_fd", usd: 1_000 })).toEqual({ ok: true });
    const bought = w.ledger.balance(companyAccount(a.id)) - before;
    expect(a.boughtFdOpen).toBeCloseTo(bought, 1); // the ledger keeps cents
    // Selling back what it bought: the normal fee, not 75%.
    const burned = () => w.ledger.entries.filter((e) => e.to === "sink:exchange_fee").reduce((s, e) => s + e.amount, 0);
    const b0 = burned();
    expect(applyAction(w, a.id, { type: "sell_fd", fd: bought / 2 })).toEqual({ ok: true });
    expect((burned() - b0) / (bought / 2)).toBeLessThan(k.sellFeeMax + 1e-9);
    expect(a.boughtFdOpen).toBeCloseTo(bought / 2, 1);
    // Selling more than it bought: the excess pays the early-sale tax.
    const b1 = burned();
    const more = bought / 2 + 1_000;
    expect(applyAction(w, a.id, { type: "sell_fd", fd: more })).toEqual({ ok: true });
    expect((burned() - b1) / more).toBeGreaterThan(launchTaxRate(w) * (1_000 / more) - 1e-9);
    expect(a.boughtFdOpen).toBe(0);
    w.ledger.assertBalanced();
  });
});

describe("beta one (Jeff, 2026-11-01): the ladder opens the beta in layers from day one", () => {
  it("blocks businesses before day 28 of the beta with a message that says so, opens them on it, and keeps them open", () => {
    const k0 = calm.unlockLadder;
    const beta: EconomyConfig = { ...calm, businesses: { ...calm.businesses, enabled: true }, unlockLadder: { ...k0, enabled: true, beta: { enabled: true } } };
    const w = createWorld({ cfg: beta, net, feeds: neutralFeeds, seed: 99 });
    const c = carrier(w, "Starter");
    fund(w, c.id, 1_000_000);
    expect(w.token.launchDay).toBeNull();
    expect(layerOpen(w, "businesses")).toBe(false);
    expect(layerBlock(w, "businesses")).toBe(`Businesses will open on day ${beta.unlockLadder.layers.businesses.afterDays} of the beta`);
    const hubId = w.net.hubs[c.homeHub]!.id;
    expect(applyAction(w, c.id, { type: "buy_business", kind: "shop", hubId }).ok).toBe(false);
    runDays(w, beta.unlockLadder.layers.businesses.afterDays + 1);
    expect(layerOpen(w, "businesses")).toBe(true);
    expect(layerOpen(w, "brokerage")).toBe(false);
    expect(w.ladder.businesses).toBe(beta.unlockLadder.layers.businesses.afterDays);
    // An open beta (the switch off) opens everything before launch, as before.
    const open = createWorld({ cfg: { ...beta, unlockLadder: { ...beta.unlockLadder, beta: { enabled: false } } }, net, feeds: neutralFeeds, seed: 99 });
    expect(layerOpen(open, "brokerage")).toBe(true);
  });
});

describe("the Back Lot v2 (2026-11-01, Jeff's morning rules): crews off the lot's board, the fee prepaid and burned, the victim a victim, heat, the NPC boards, yard security, the lessor's cover", () => {
  const lotCfg: EconomyConfig = {
    ...calm,
    token: { ...calm.token, catalogue: { ...calm.token.catalogue, enabled: true } },
    robbery: {
      ...calm.robbery,
      enabled: true,
      rigShare: 1,
      takeLocked: true,
      lot: {
        ...calm.robbery.lot,
        enabled: true,
        crews: { ...calm.robbery.lot.crews, skill: [1, 1], discretion: [0, 0], priceMult: [1, 1] },
        baseOdds: 1,
        maxOdds: 1,
        catchOnMiss: 2,
        catchOnHit: 2,
        heat: { ...calm.robbery.lot.heat, findAtMax: 1 },
      },
    },
  };

  it("hires off the board at the boards' fee, burned, with no stake, no cooldown, no shield and nothing on Channel 19; a hit pays the boards' prices less the wash, spend-only, and the victim gets nothing back; a crew that talks heats the hirer", () => {
    const w = createWorld({ cfg: lotCfg, net, feeds: neutralFeeds, seed: 96, keepLedgerEntries: true });
    const hirer = carrier(w, "Hirer");
    const victim = carrier(w, "Victim");
    addTruck(w, hirer, "owned", "workhorse", "van");
    const target = addTruck(w, victim, "owned", "workhorse", "van");
    const other = addTruck(w, victim, "owned", "workhorse", "van");
    fund(w, hirer.id, 300_000);
    const k = lotCfg.robbery;
    const crew = crewById(w, undefined)!;
    expect(w.backlot.crews).toHaveLength(k.lot.crews.count);
    const fee = lotFeeFd(w, target, crew);
    expect(fee).toBeCloseTo(Math.max(k.lot.feeMinFd, k.lot.feeShareOfBoard * k.rigShare * chopBoardPrice(w, target)) * crew.priceMult, 2);
    const before = w.ledger.balance(companyAccount(hirer.id));
    // A brand-new company is fair game, and a second crew on the same company is fine.
    expect(applyAction(w, hirer.id, { type: "hire_crew", truckId: target.id, crewId: crew.id })).toEqual({ ok: true });
    expect(applyAction(w, hirer.id, { type: "hire_crew", truckId: other.id, crewId: crew.id })).toEqual({ ok: true });
    expect(applyAction(w, hirer.id, { type: "hire_crew", truckId: other.id, crewId: 999 })).toEqual({ ok: false, reason: "a crew is already on that truck" });
    const job = crewOn(w, target.id)!;
    expect(job.feeFd).toBeCloseTo(fee, 2);
    expect(job.stakeFd).toBeUndefined();
    expect(job.crew?.name).toBe(crew.name);
    expect(before - w.ledger.balance(companyAccount(hirer.id))).toBeCloseTo(fee + lotFeeFd(w, other, crew), 2);
    expect(w.robbery.feed).toHaveLength(0);
    expect(heatOf(hirer)).toBeCloseTo(2 * k.lot.heat.perHire, 6);
    // The hit: the rig, at the chop board's price less the wash, spend-only; nothing goes back to the victim.
    const price = chopBoardPrice(w, target);
    const multBefore = chopBoardMult(w, "workhorse");
    const hirerBefore = w.ledger.balance(companyAccount(hirer.id));
    const lockedBefore = w.ledger.locked(companyAccount(hirer.id));
    lotStrike(w, job, target, victim, "road");
    expect(job.status).toBe("hit");
    expect(w.ledger.balance(companyAccount(hirer.id)) - hirerBefore).toBeCloseTo(price * (1 - k.washFee), 1);
    expect(w.ledger.locked(companyAccount(hirer.id)) - lockedBefore).toBeCloseTo(price * (1 - k.washFee), 1);
    expect(w.robbery.stats.victimsPaidFd).toBe(0);
    expect(target.status).toBe("retired");
    expect(chopBoardMult(w, "workhorse")).toBeLessThan(multBefore);
    // Channel 19 heard of the hit with no name on it, then of the crew getting pinched and talking.
    const hit = w.robbery.feed.find((f) => f.kind === "hit")!;
    expect(hit.hirerId).toBe(0);
    const caught = w.robbery.feed.find((f) => f.kind === "caught")!;
    expect(caught.hirerId).toBe(hirer.id);
    expect(w.robbery.stats.caught).toBe(1);
    expect(w.robbery.stats.talked).toBe(1);
    expect(heatOf(hirer)).toBeCloseTo(2 * k.lot.heat.perHire + k.lot.heat.perTalk, 6);
    w.ledger.assertBalanced();
  });

  it("odds: a bare truck in the open is the base; fittings, the lessor's tracker and a security manager cut them; a fully secured yard is out of reach; the lessor's policy carries the cargo deductible", () => {
    const w = createWorld({ cfg: lotCfg, net, feeds: neutralFeeds, seed: 97 });
    const victim = carrier(w, "Victim");
    const bare = addTruck(w, victim, "owned", "workhorse", "van");
    const leased = addTruck(w, victim, "npc", "workhorse", "van");
    const k = lotCfg.robbery.lot;
    const crew = { skill: 1 };
    expect(lotOdds(w, bare, victim, crew, "road")).toBeCloseTo(k.baseOdds, 6);
    expect(lotOdds(w, bare, victim, crew, "truckStop")).toBe(0);
    expect(lotOdds(w, leased, victim, crew, "road")).toBeCloseTo(k.baseOdds * (1 - k.cuts.tracker), 6);
    bare.security = { tracker: true, locks: true, camera: true };
    expect(lotOdds(w, bare, victim, crew, "road")).toBeCloseTo(k.baseOdds * (1 - k.cuts.tracker - k.cuts.locks - k.cuts.camera), 6);
    expect(lotOdds(w, bare, victim, { skill: 0.6 }, "road")).toBeCloseTo(k.baseOdds * (1 - k.cuts.tracker - k.cuts.locks - k.cuts.camera) * (1 - k.skillSpan * 0.4), 6);
    // Yard security needs a yard and the lot; all of it and nothing at home is within reach.
    fund(w, victim.id, 500_000);
    expect(applyAction(w, victim.id, { type: "buy_item", item: "yardGate", pay: "fd" })).toEqual({ ok: false, reason: "you need a yard for yard security" });
    expect(applyAction(w, victim.id, { type: "buy_item", item: "yardSmall", pay: "fd" })).toEqual({ ok: true });
    expect(applyAction(w, victim.id, { type: "buy_item", item: "yardGate", pay: "fd" })).toEqual({ ok: true });
    expect(applyAction(w, victim.id, { type: "buy_item", item: "yardGate", pay: "fd" })).toEqual({ ok: false, reason: "already installed" });
    expect(yardCut(w, victim)).toBeCloseTo(k.yard.yardGate.cut, 6);
    for (const item of ["yardCameras", "yardLighting", "yardGuard"] as const) expect(applyAction(w, victim.id, { type: "buy_item", item, pay: "fd" })).toEqual({ ok: true });
    expect(yardCut(w, victim)).toBe(1);
    expect(lotOdds(w, leased, victim, crew, "yard")).toBe(0);
    expect(w.robbery.stats.yardSecurityFd).toBeGreaterThan(0);
    // The free path's rig: the lessor's policy carries the cargo deductible.
    const lane = w.net.lanesFrom[leased.hub]![0]!;
    const load = { ...testLoad(w, lane), cargoValue: 20_000, status: "assigned" as const, carrierId: victim.id, truckId: leased.id };
    w.loads.set(load.id, load);
    leased.loadId = load.id;
    leased.status = "loaded";
    const cash = w.ledger.balance(companyAccount(victim.id));
    stealCargo(w, leased, victim, load, true);
    expect(w.ledger.balance(companyAccount(victim.id))).toBeCloseTo(cash, 2);
    w.ledger.assertBalanced();
  });

  it("heat: a review of a hot company becomes an investigation that convicts, fines three times the quarter's fees, suspends the authority and halves the heat; heat cools daily, faster when laying low", () => {
    const w = createWorld({ cfg: lotCfg, net, feeds: neutralFeeds, seed: 98, keepLedgerEntries: true });
    const hirer = carrier(w, "Hirer");
    const victim = carrier(w, "Victim");
    addTruck(w, hirer, "owned", "workhorse", "van");
    const target = addTruck(w, victim, "owned", "workhorse", "van");
    fund(w, hirer.id, 300_000);
    const crew = crewById(w, undefined)!;
    expect(applyAction(w, hirer.id, { type: "hire_crew", truckId: target.id, crewId: crew.id })).toEqual({ ok: true });
    const fee = crewOn(w, target.id)!.feeFd!;
    hirer.heat = 100;
    const k = lotCfg.robbery.lot.heat;
    const cash = w.ledger.balance(companyAccount(hirer.id));
    complianceReview(w, hirer);
    expect(w.robbery.stats.investigations).toBe(1);
    expect(w.robbery.stats.convictions).toBe(1);
    expect(w.robbery.stats.finesFd).toBeCloseTo(Math.round(k.fineMultOfFees * fee), 2);
    expect(cash - w.ledger.balance(companyAccount(hirer.id))).toBeCloseTo(Math.round(k.fineMultOfFees * fee), 2);
    expect(hirer.authority.status).toBe("suspended");
    expect(hirer.authority.suspendedUntil).toBe(dayOf(w.t, w.cfg) + k.suspendDays);
    expect(heatOf(hirer)).toBeCloseTo(50, 6);
    // Cooling: the daily step, and twice as fast once the company has laid low.
    runDays(w, 1);
    expect(heatOf(hirer)).toBeCloseTo(50 - k.decayPerDay, 3);
    w.backlot.lastHireDay.set(hirer.id, -1_000);
    runDays(w, 1);
    expect(heatOf(hirer)).toBeCloseTo(50 - k.decayPerDay - k.decayPerDay * k.quietMult, 3);
    w.ledger.assertBalanced();
  });
});

describe("the first bid by hand (sprint 1, 2026-11-02): a one-truck company's standing orders wait for the owner's first bid", () => {
  const byHand: EconomyConfig = { ...calm, freeEntry: { ...calm.freeEntry, firstBidByHand: true } };
  // The web's default dispatcher, in short: a counter at break-even + 25%, a floor, a reposition toward open freight, a book-now at +20%.
  const orders: StandingOrder[] = [
    { kind: "bid", maxDeadheadMi: 150, price: { mode: "breakEvenPlus", pct: 0.25 } },
    { kind: "floor", breakEvenPlusPct: 0.05 },
    { kind: "reposition", afterIdleRounds: 1, to: { openLoadsWithinMi: 400 } },
    { kind: "bookNow", breakEvenPlusPct: 0.2, maxDeadheadMi: 150 },
  ];
  const dal = net.hubs.findIndex((h) => h.id === "DAL");
  const starter = (w: World) => formCompany(w, { name: "Starter", role: "carrier", homeHubId: "DAL", strategy: "player:test", human: true, orders, freePath: true });
  /** An open van load on a hub's longest lane at 10 FD/mi, book-now included: it beats every NPC load on the board. */
  const richLoad = (w: World, origin = dal) => {
    const lane = net.lanesFrom[origin]!.reduce((a, b) => (b.miles > a.miles ? b : a));
    const load = testLoad(w, lane);
    w.loads.set(load.id, load);
    return load;
  };
  // Oklahoma City: 203 road miles from Dallas, past the dispatcher's 150-mile reach and inside the reposition order's 400.
  const okc = net.hubs.findIndex((h) => h.id === "OKC");

  it("keeps the orders inert, the book-now closed and the truck at home until the owner bids by hand, then runs them", () => {
    const w = createWorld({ cfg: byHand, net, feeds: neutralFeeds, seed: 61 });
    const c = starter(w);
    const truck = w.trucksByCompany.get(c.id)![0]!;
    expect(ordersWaitForHand(w, c)).toBe(true);
    const load = richLoad(w);
    runDays(w, 6 / 24); // book-now checks at 02:00 and 04:00, then the 06:00 round
    expect(load.status).toBe("open");
    expect(truck.status).toBe("idle");
    expect(c.bidStats.truckRounds).toBe(0);
    // A loaded board next door doesn't move the truck either: it waits at home.
    expect(hubMiles(w, dal, okc)).toBeGreaterThan(150);
    for (let i = 0; i < 3; i++) richLoad(w, okc);
    runDays(w, 12 / 24); // the 18:00 round: two rounds idle, the reposition order would fire
    expect(truck.status).toBe("idle");
    expect(truck.hub).toBe(dal);
    // Changing the dispatcher isn't a bid.
    expect(applyAction(w, c.id, { type: "set_standing_orders", orders })).toEqual({ ok: true });
    expect(ordersWaitForHand(w, c)).toBe(true);
    // The owner's first bid lifts the gate, win or lose: cancelled before the round, the dispatcher still takes over.
    expect(applyAction(w, c.id, { type: "place_bid", truckId: truck.id, loadId: load.id, rate: 6 })).toEqual({ ok: true });
    expect(c.firstHandBidDay).toBe(0);
    expect(ordersWaitForHand(w, c)).toBe(false);
    expect(applyAction(w, c.id, { type: "cancel_bid", truckId: truck.id })).toEqual({ ok: true });
    runDays(w, 12 / 24); // to the next 06:00 round: booked, loaded and on the road by now
    expect(load.status).not.toBe("open");
    expect(load.carrierId).toBe(c.id);
    expect(truck.loadId).toBe(load.id);
  });

  it("with the switch off, or with a second truck, the dispatcher runs from the first round, and runs the truck empty to freight", () => {
    const off = createWorld({ cfg: calm, net, feeds: neutralFeeds, seed: 62 });
    const a = starter(off);
    expect(ordersWaitForHand(off, a)).toBe(false);
    const loadA = richLoad(off);
    runDays(off, 6 / 24);
    expect(loadA.status).not.toBe("open");
    expect(loadA.carrierId).toBe(a.id);

    const two = createWorld({ cfg: byHand, net, feeds: neutralFeeds, seed: 63 });
    const b = starter(two);
    addTruck(two, b, "owned", "workhorse", "van");
    expect(ordersWaitForHand(two, b)).toBe(false);
    const loadB = richLoad(two);
    runDays(two, 6 / 24);
    expect(loadB.status).not.toBe("open");
    expect(loadB.carrierId).toBe(b.id);

    const roam = createWorld({ cfg: calm, net, feeds: neutralFeeds, seed: 64 });
    const r = starter(roam);
    const truck = roam.trucksByCompany.get(r.id)![0]!;
    for (let i = 0; i < 3; i++) richLoad(roam, okc);
    runDays(roam, 6 / 24);
    expect(truck.status).toBe("repositioning");
  });

  it("bots place their first bid by hand, the way a player would, so their companies don't stall", () => {
    const w = createWorld({ cfg: byHand, net, feeds: neutralFeeds, seed: 65 });
    populate(w, { freeOwnerOperators: 60, fleets: 10, brokers: 6 });
    const starters = w.companies.filter((c) => c.freePath);
    expect(starters.every((c) => ordersWaitForHand(w, c))).toBe(true);
    runDays(w, 2, ruleBotHook); // day 0's rounds pass the starters by; the hook at midnight bids; day 1's rounds clear
    const bid = starters.filter((c) => c.firstHandBidDay !== null);
    expect(bid.length).toBeGreaterThan(starters.length / 2);
    for (const c of bid) expect(c.firstHandBidDay).toBeLessThanOrEqual(1);
    expect(starters.some((c) => c.bidStats.wins > 0)).toBe(true);
    // With the switch off nobody bids by hand: the orders did it.
    const off = createWorld({ cfg: calm, net, feeds: neutralFeeds, seed: 65 });
    populate(off, { freeOwnerOperators: 60, fleets: 10, brokers: 6 });
    runDays(off, 2, ruleBotHook);
    expect(off.companies.every((c) => c.firstHandBidDay === null)).toBe(true);
    expect(off.companies.filter((c) => c.freePath && c.bidStats.wins > 0).length).toBeGreaterThan(0);
  });
});

describe("the factoring contract (Jeff, 2026-11-02): three months over the whole fleet, priced by the fleet, every discount a sink; a broker's payables within its bond", () => {
  const k = calm.token.payment.factoring.contract;
  const withContract = (contract: Partial<typeof k> = {}): EconomyConfig => ({
    ...calm,
    token: {
      ...calm.token,
      staking: { ...calm.token.staking, enabled: true },
      pools: { ...calm.token.pools, enabled: true }, // on, as in the live levers: the contract stands them down
      payment: { ...calm.token.payment, enabled: true, factoring: { ...calm.token.payment.factoring, contract: { ...k, enabled: true, ...contract } } },
    },
  });
  const on = withContract();
  const broker = (w: World, name = "Broker") => formCompany(w, { name, role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false });
  const today = (w: World) => dayOf(w.t, w.cfg);

  it("runs three full game months from signing, can't be left early, lapses at its end unless renewed, and a renewal re-reads the fleet", () => {
    const w = createWorld({ cfg: on, net, feeds: neutralFeeds, seed: 61, keepLedgerEntries: true });
    const c = carrier(w);
    fund(w, c.id, 500_000);
    addTruck(w, c, "owned", "workhorse", "van");
    const term = k.months * on.time.daysPerMonth;
    expect(term).toBe(90);
    expect(applyAction(w, c.id, { type: "set_pay_terms", terms: "factor" })).toEqual({ ok: true });
    expect(c.factoring).toMatchObject({ until: term, stakeFd: 0, rate: 0.06, trucks: 1, renew: false });
    expect(w.ledger.balance(contractAccount(c.id))).toBe(0); // no stake behind it
    // No early exit: asking for net only says what to lapse into.
    expect(applyAction(w, c.id, { type: "set_pay_terms", terms: "net" })).toEqual({ ok: true });
    expect(c.factoring).not.toBeNull();
    expect(c.payTerms).toBe("factor");
    runDays(w, term - 1);
    expect(today(w)).toBe(term - 1);
    expect(c.factoring).not.toBeNull();
    runDays(w, 1);
    expect(c.factoring).toBeNull();
    expect(c.payTerms).toBe("net");
    // Signed again, then asked to renew; four more trucks join before the term ends, and the renewal prices them.
    expect(applyAction(w, c.id, { type: "set_pay_terms", terms: "factor" })).toEqual({ ok: true });
    const end = c.factoring!.until;
    expect(applyAction(w, c.id, { type: "set_pay_terms", terms: "factor" })).toEqual({ ok: true });
    expect(c.factoring!.renew).toBe(true);
    for (let i = 0; i < 4; i++) addTruck(w, c, "owned", "workhorse", "van");
    expect(c.factoring!.rate).toBe(0.06); // fixed for the term
    runDays(w, end - today(w) + 1);
    expect(c.factoring).toMatchObject({ until: end + term, trucks: 5, renew: false });
    expect(c.factoring!.rate).toBeCloseTo(factoringRate(w, 5), 12);
    const log = w.factoringLog!;
    expect(log.contracts.map((x) => x.renewal)).toEqual([false, false, true]);
    expect(log.lapses).toBe(1);
  });

  it("prices a carrier by its fleet, 6% at one truck down a straight line to a 2.5% floor at fifty, and a broker at a flat 5%", () => {
    const w = createWorld({ cfg: on, net, feeds: neutralFeeds, seed: 62 });
    expect(factoringRate(w, 0)).toBe(0.06);
    expect(factoringRate(w, 1)).toBe(0.06);
    expect(factoringRate(w, 25.5)).toBeCloseTo(0.0425, 12);
    expect(factoringRate(w, 50)).toBeCloseTo(0.025, 12);
    expect(factoringRate(w, 80)).toBeCloseTo(0.025, 12);
    for (let n = 1; n < 60; n++) expect(factoringRate(w, n + 1)).toBeLessThanOrEqual(factoringRate(w, n));
    expect((factoringRate(w, 1) - factoringRate(w, 2)) * 100).toBeCloseTo(3.5 / 49, 10); // about 0.071 points a truck
    const b = broker(w);
    expect(applyAction(w, b.id, { type: "set_pay_terms", terms: "factor" })).toEqual({ ok: true });
    expect(b.factoring!.rate).toBe(0.05);
  });

  it("factors every invoice of the whole fleet on delivery, a truck added mid-term too, and the discount is a sink that refills the reserve, never a burn", () => {
    const w = createWorld({ cfg: on, net, feeds: neutralFeeds, seed: 63, keepLedgerEntries: true });
    const c = carrier(w);
    fund(w, c.id, 100_000);
    addTruck(w, c, "owned", "workhorse", "van");
    expect(applyAction(w, c.id, { type: "set_pay_terms", terms: "factor" })).toEqual({ ok: true });
    const later = addTruck(w, c, "owned", "workhorse", "van");
    // Quick pay is closed while the contract runs: asking for it only sets the terms to lapse into.
    expect(applyAction(w, c.id, { type: "set_pay_terms", terms: "quick" })).toEqual({ ok: true });
    const before = w.ledger.balance(companyAccount(c.id));
    bill(w, { payer: 0, faucet: "faucet:npc_shipper", payee: c, amountFd: 10_000, ref: "load:test", truckId: later.id });
    expect(w.ledger.balance(companyAccount(c.id)) - before).toBeCloseTo(9_400, 2);
    expect(w.ledger.balance("sink:factoring_fee")).toBeCloseTo(600, 2);
    expect(w.receivables.at(-1)).toMatchObject({ holder: HOLDER_NPC_FACTOR, amountFd: 10_000 });
    expect(w.factoringLog!.contracts[0]).toMatchObject({ invoicesFd: 10_000, feesFd: 600 });
    // Not whole-fleet: a truck added after signing waits for its due day.
    const some = createWorld({ cfg: withContract({ wholeFleet: false }), net, feeds: neutralFeeds, seed: 63 });
    const s = carrier(some);
    addTruck(some, s, "owned", "workhorse", "van");
    expect(applyAction(some, s.id, { type: "set_pay_terms", terms: "factor" })).toEqual({ ok: true });
    const extra = addTruck(some, s, "owned", "workhorse", "van");
    bill(some, { payer: 0, faucet: "faucet:npc_shipper", payee: s, amountFd: 10_000, ref: "load:test", truckId: extra.id });
    expect(some.receivables.at(-1)).toMatchObject({ holder: s.id });
    // In the circular economy the discount goes where the lessor's share goes: back to the reserve, nothing burned.
    expect(CIRCULAR_BURNS.has("sink:factoring_fee") || BURN_TAGS.has("sink:factoring_fee")).toBe(false);
    const l = new Ledger(true, { enabled: true, capFd: 1_000_000, shares: { reserve: 0.6, pool: 0.025, airdrop: 0.023 } });
    l.post(0, "faucet:npc_factor", "co:1", 10_000, "load:1");
    l.post(0, "co:1", "sink:factoring_fee", 600, "load:1");
    l.post(0, "co:1", "sink:npc_lease", 1_500, "load:2");
    expect(l.reserve()).toBe(600_000 - 10_000 + 600 + 1_500);
    expect(l.burned()).toBe(0);
    w.ledger.assertBalanced();
  });

  it("stands the pools down: the NPC insurer writes at its own price into its sink, and no pool takes deposits", () => {
    const w = createWorld({ cfg: on, net, feeds: neutralFeeds, seed: 64, keepLedgerEntries: true });
    const c = carrier(w);
    fund(w, c.id, 2_000_000);
    addTruck(w, c, "owned", "workhorse", "van");
    expect(applyAction(w, c.id, { type: "deposit_pool", line: "insurance", amountFd: 1_000_000 })).toEqual({ ok: false, reason: "pools aren't open" });
    const plain = { ...on, token: { ...on.token, pools: { ...on.token.pools, enabled: false } } };
    const base = quote(createWorld({ cfg: plain, net, feeds: neutralFeeds, seed: 64 }), c).annualPerTruck;
    signPolicy(w, c, "rewrite");
    expect(c.insurance.writer).toBe("npc");
    expect(c.insurance.annualPerTruck).toBeCloseTo(base, 6); // no backstop markup: there is no pool to be thin
    runDays(w, 7);
    expect(w.ledger.balance("sink:insurance")).toBeGreaterThan(0);
    expect(w.ledger.balance(poolAccount("insurance"))).toBe(0);
  });

  it("never buys a player shipper's paper: a shipper that defaults leaves its carrier unpaid and the factor out of it", () => {
    const w = createWorld({ cfg: on, net, feeds: neutralFeeds, seed: 65, keepLedgerEntries: true });
    const c = carrier(w);
    addTruck(w, c, "owned", "workhorse", "van");
    expect(applyAction(w, c.id, { type: "set_pay_terms", terms: "factor" })).toEqual({ ok: true });
    const shipper = carrier(w, "Shipper");
    bill(w, { payer: shipper.id, payee: c, amountFd: 8_000, ref: "load:shipper" });
    expect(w.receivables.at(-1)).toMatchObject({ holder: c.id, payer: shipper.id });
    shipper.liquidatingSince = 0;
    w.receivables.at(-1)!.dueDay = 0;
    const before = w.ledger.balance(companyAccount(c.id));
    dailyReceivables(w);
    expect(w.ledger.balance(companyAccount(c.id))).toBe(before);
    expect(w.ledger.entries.some((e) => e.from === "faucet:npc_factor")).toBe(false);
  });

  it("caps a broker's accounts payable at its posted bond: a booking past it is refused with the reason, a post past it passes the broker by, and the bond can't be pulled under it", () => {
    const w = createWorld({ cfg: on, net, feeds: neutralFeeds, seed: 66, keepLedgerEntries: true });
    const b = broker(w);
    fund(w, b.id, 100_000);
    expect(applyAction(w, b.id, { type: "stake_fd", fd: 75_000 })).toEqual({ ok: true });
    const c = carrier(w);
    // 70k owed to carriers on delivered loads: 5k of room under the bond.
    w.receivables.push({ id: w.nextReceivableId++, payer: b.id, payeeId: c.id, amountFd: 70_000, dueDay: 30, holder: c.id });
    expect(brokerApFd(w, b.id)).toBe(70_000);
    const lane = net.lanes.find((l) => l.miles > 400 && l.miles < 600)!;
    const load = { ...testLoad(w, lane), brokerId: b.id };
    w.loads.set(load.id, load);
    const big = 6_000 / lane.miles;
    expect(bookingCapBlock(w, load, big)).toMatch(/can't owe carriers more than its bond of \d+ FD, and it already owes \d+ FD$/);
    expect(w.factoringLog!.bookingsCapped).toBe(1);
    expect(bookingCapBlock(w, load, 4_000 / lane.miles)).toBeNull();
    // A post counts what is open on the board too: this load, open at its ceiling, plus a new one past the room.
    const books = brokerBooks(w);
    expect(books.get(b.id)!.postedFd).toBeCloseTo(load.ceiling * lane.miles, 6);
    expect(apCapBlock(w, b, books.get(b.id), 75_000 - 70_000 - load.ceiling * lane.miles + 1, true)).not.toBeNull();
    expect(apCapBlock(w, b, books.get(b.id), 75_000 - 70_000 - load.ceiling * lane.miles - 1, true)).toBeNull();
    // The bond backs the payables: no unstaking under them.
    expect(applyAction(w, b.id, { type: "unstake_fd", fd: 10_000, instant: false })).toEqual({ ok: false, reason: "your bond backs what you owe carriers: pay them first" });
    expect(applyAction(w, b.id, { type: "unstake_fd", fd: 4_000, instant: false })).toEqual({ ok: true });
    // Off, there's no cap.
    const off = createWorld({ cfg: calm, net, feeds: neutralFeeds, seed: 66 });
    const ob = broker(off);
    const ol = { ...testLoad(off, lane), brokerId: ob.id };
    expect(bookingCapBlock(off, ol, 1_000)).toBeNull();
  });

  it("holds every broker's payables within its bond while the bots run the world, and settles their paper without a faucet", () => {
    const w = createWorld({ cfg: on, net, feeds: neutralFeeds, seed: 67, keepLedgerEntries: true });
    populate(w, { freeOwnerOperators: 60, fleets: 12, brokers: 4 });
    for (let d = 0; d < 45; d++) {
      runDays(w, 1, ruleBotHook);
      for (const c of w.companies) if (c.role === "broker" && c.liquidatingSince === null) expect(brokerApFd(w, c.id)).toBeLessThanOrEqual(c.stakedFd + 0.01);
    }
    const log = w.factoringLog!;
    expect(log.uncoveredFd).toBe(0);
    expect(log.overdraftFd).toBe(0);
    // Owned-truck carriers sign when thin; the discounts they paid are the sink's whole balance.
    const fees = log.contracts.reduce((s, x) => s + x.feesFd, 0);
    expect(log.contracts.length).toBeGreaterThan(0);
    expect(Math.abs(w.ledger.balance("sink:factoring_fee") - fees)).toBeLessThan(1); // the ledger rounds each entry to the cent
    w.ledger.assertBalanced();
  });

  it("makes the NPC factor whole from a defaulting broker's bond first, then its carriers, and holds the bond through the liquidation until the paper is paid", () => {
    const w = createWorld({ cfg: on, net, feeds: neutralFeeds, seed: 68, keepLedgerEntries: true });
    const b = broker(w);
    fund(w, b.id, 60_000);
    expect(applyAction(w, b.id, { type: "stake_fd", fd: 60_000 })).toEqual({ ok: true });
    const drain = (x: World, id: number) => x.ledger.post(x.t, companyAccount(id), "sink:fuel", Math.max(0, x.ledger.balance(companyAccount(id))), "test");
    drain(w, b.id); // broke: nothing but the bond to pay with
    const c1 = carrier(w, "Net carrier");
    const c2 = carrier(w, "Factored carrier");
    // The carrier's own paper falls due first in the list; the factor's 50k beside it. The bond is 60k, short of the 70k.
    w.receivables.push({ id: w.nextReceivableId++, payer: b.id, payeeId: c1.id, amountFd: 20_000, dueDay: 0, holder: c1.id });
    w.receivables.push({ id: w.nextReceivableId++, payer: b.id, payeeId: c2.id, amountFd: 50_000, dueDay: 0, holder: HOLDER_NPC_FACTOR });
    startLiquidation(w, b);
    expect(b.stakedFd).toBe(60_000); // the bond stays behind the paper
    expect(w.ledger.balance(stakeAccount(b.id))).toBe(60_000);
    const c1Before = w.ledger.balance(companyAccount(c1.id));
    dailyReceivables(w);
    expect(w.ledger.balance("sink:npc_factor")).toBeCloseTo(50_000, 2); // the factor first, in full
    expect(w.ledger.balance(companyAccount(c1.id)) - c1Before).toBeCloseTo(10_000, 2); // the carrier gets what's left
    expect(b.stakedFd).toBeCloseTo(0, 6);
    const log = w.factoringLog!;
    expect(log.bondToNpcFd).toBeCloseTo(50_000, 2);
    expect(log.uncoveredFd).toBe(0);
    expect(w.receivables).toHaveLength(0);
    // With the paper paid, the liquidation can finish and the broker restart.
    b.liquidatingSince = -on.insolvency.restartAfterDays;
    processLiquidations(w);
    expect(b.liquidatingSince).toBeNull();
    // Within the cap the bond covers all of it: a 75k bond against 70k of paper pays every holder in full.
    const w2 = createWorld({ cfg: on, net, feeds: neutralFeeds, seed: 68, keepLedgerEntries: true });
    const b2 = broker(w2);
    fund(w2, b2.id, 75_000);
    expect(applyAction(w2, b2.id, { type: "stake_fd", fd: 75_000 })).toEqual({ ok: true });
    drain(w2, b2.id);
    const d1 = carrier(w2, "Net carrier");
    const d1Before = w2.ledger.balance(companyAccount(d1.id));
    w2.receivables.push({ id: w2.nextReceivableId++, payer: b2.id, payeeId: d1.id, amountFd: 20_000, dueDay: 0, holder: d1.id });
    w2.receivables.push({ id: w2.nextReceivableId++, payer: b2.id, payeeId: d1.id, amountFd: 50_000, dueDay: 0, holder: HOLDER_NPC_FACTOR });
    startLiquidation(w2, b2);
    dailyReceivables(w2);
    expect(w2.ledger.balance("sink:npc_factor")).toBeCloseTo(50_000, 2);
    expect(w2.ledger.balance(companyAccount(d1.id)) - d1Before).toBeCloseTo(20_000, 2);
    expect(b2.stakedFd).toBeCloseTo(5_000, 6);
    w.ledger.assertBalanced();
    w2.ledger.assertBalanced();
  });
});

describe("the population dial (Jeff, 2026-11-02): the ratio held in a band by the simulated carriers, never by freight or money", () => {
  const dial = (d: Partial<EconomyConfig["population"]["dial"]> = {}, base: EconomyConfig = calm): EconomyConfig => ({
    ...base,
    population: { ...base.population, dial: { ...base.population.dial, enabled: true, ...d } },
  });
  /** A day closed with this many loads posted against this many trucks on the road (the dial reads nothing else). */
  const closeWith = (w: World, day: number, posted: number, trucks: number) => {
    w.metrics.days.push({ ...(w.metrics.days.at(-1) ?? ({} as never)), day, posted, trucksInService: trucks } as never);
    dailyPopulationDial(w, day);
  };

  it("reads the window's mean against the band, and only once the window is full and the opening is past", () => {
    expect(bandState(0.49, [0.5, 1.2])).toBe("under");
    expect(bandState(0.5, [0.5, 1.2])).toBe("within");
    expect(bandState(1.2, [0.5, 1.2])).toBe("within");
    expect(bandState(1.21, [0.5, 1.2])).toBe("over");
    const w = createWorld({ cfg: dial({ windowDays: 7, startDay: 10, band: [0.5, 1.2] }), net, feeds: neutralFeeds, seed: 71 });
    // A deep slump from day 0: nothing before day 10, however low the ratio.
    for (let d = 0; d < 10; d++) closeWith(w, d, 300, 1_000);
    expect(dialState(w)).toBe("within");
    closeWith(w, 10, 300, 1_000);
    expect(dialState(w)).toBe("under");
    expect(w.population!.mean).toBeCloseTo(0.3, 12);
    // Good days lift the mean back slowly, as the window turns over: (5 × 0.3 + 2 × 0.9) / 7 = 0.47, then 0.56.
    for (let d = 11; d < 13; d++) closeWith(w, d, 900, 1_000);
    expect(dialState(w)).toBe("under");
    closeWith(w, 13, 900, 1_000);
    expect(dialState(w)).toBe("within");
    expect(w.population!.daysUnder).toBe(3);
    // A boom: over the ceiling once the window's mean passes 1.2, (3 × 0.9 + 4 × 1.5) / 7 = 1.24 on the fourth day.
    for (let d = 14; d < 17; d++) closeWith(w, d, 1_500, 1_000);
    expect(dialState(w)).toBe("within");
    closeWith(w, 17, 1_500, 1_000);
    expect(dialState(w)).toBe("over");
    expect(w.population!.daysOver).toBe(1);
    // Off, the state is always within and nothing is kept.
    const off = createWorld({ cfg: calm, net, feeds: neutralFeeds, seed: 71 });
    for (let d = 0; d < 20; d++) closeWith(off, d, 100, 1_000);
    expect(dialState(off)).toBe("within");
    expect(off.population).toBeUndefined();
  });

  it("under the floor a bot that went under leaves the market instead of restarting, what it owes written off as a bankruptcy's and tagged; inside the band it restarts as before", () => {
    const run = (state: "under" | "within") => {
      const w = createWorld({ cfg: dial({ startDay: 0 }), net, feeds: neutralFeeds, seed: 72, keepLedgerEntries: true });
      populate(w, { freeOwnerOperators: 4, fleets: 0, brokers: 0 });
      const c = w.companies.find((x) => x.role === "carrier")!;
      w.ledger.post(w.t, companyAccount(c.id), "sink:fuel", w.ledger.balance(companyAccount(c.id)) + 10_000, "test"); // 10k in the red
      startLiquidation(w, c);
      c.liquidatingSince = -on_restartAfter();
      w.population = { daily: [], mean: 0, state, retired: 0, woundDown: 0, entered: 0, daysUnder: 0, daysOver: 0 };
      processLiquidations(w);
      return { w, c };
    };
    const on_restartAfter = () => calm.insolvency.restartAfterDays;
    const held = run("under");
    expect(held.c.retiredDay).toBe(0);
    expect(held.c.liquidatingSince).not.toBeNull(); // never restarted
    expect(held.w.trucksByCompany.get(held.c.id)!.filter((t) => t.status !== "retired")).toHaveLength(0);
    // Since 2026-11-08 (economy-emission.md §16.6) a retired bot leaves nothing behind: what it owed is written off through
    // the bankruptcy faucet, tagged so it shows, and its account is never posted to again. Its liquidation was counted once.
    expect(held.w.ledger.entries.some((e) => e.from === "faucet:bankruptcy_writeoff")).toBe(true);
    expect(held.w.ledger.balance(companyAccount(held.c.id))).toBeCloseTo(0, 6);
    expect(held.c.bankruptcies).toBe(1);
    expect(held.w.population!.retired).toBe(1);
    // A player is never held, whatever the dial reads.
    const back = run("within");
    expect(back.c.retiredDay).toBeUndefined();
    expect(back.c.liquidatingSince).toBeNull();
    expect(back.w.ledger.entries.some((e) => e.from === "faucet:bankruptcy_writeoff")).toBe(true);
  });

  it("acts slowly on the bots alone: over the ceiling a few entrants a week on the free path with no grant, under the floor a few of the weakest wind down and leave", () => {
    // A band the world never leaves on its own, so only the states set here act.
    const k = { startDay: 0, entrantsPerWeek: 3, windDownPerWeek: 2, band: [0, 1e9] as const };
    const w = createWorld({ cfg: dial(k), net, feeds: neutralFeeds, seed: 73, keepLedgerEntries: true });
    populate(w, { freeOwnerOperators: 20, fleets: 4, brokers: 1 });
    const player = formCompany(w, { name: "Player", role: "carrier", homeHubId: "DAL", strategy: "player:test", orders: [], freePath: true, human: true });
    const grants = () => w.ledger.entries.filter((e) => e.from === "faucet:starting_grant").length;
    const before = { companies: w.companies.length, grants: grants() };
    w.population = { daily: [], mean: 2, state: "over", retired: 0, woundDown: 0, entered: 0, daysUnder: 0, daysOver: 0 };
    ruleBotHook(w, 0);
    expect(w.companies.length - before.companies).toBe(3);
    expect(grants()).toBe(before.grants); // the entrants mint nothing
    const entrants = w.companies.slice(before.companies);
    expect(entrants.every((c) => c.freePath && w.trucksByCompany.get(c.id)!.some((t) => t.lease === "npc"))).toBe(true);
    runDays(w, 1);
    ruleBotHook(w, dayOf(w.t, w.cfg)); // not a dial day: nothing more
    expect(w.companies.length - before.companies).toBe(3);
    // Under the floor: the losing bots wind down, two a week at most; the player never.
    runDays(w, 62, ruleBotHook);
    for (const c of w.companies) if (c.role === "carrier") c.operating.costFd += 1e6; // every carrier deep in the red on its books
    runDays(w, 14, ruleBotHook);
    runDays(w, 7 - (dayOf(w.t, w.cfg) % 7));
    expect(dayOf(w.t, w.cfg) % 7).toBe(0);
    w.population!.state = "under";
    ruleBotHook(w, dayOf(w.t, w.cfg));
    const winding = w.companies.filter((c) => c.windingDownDay !== undefined);
    expect(winding.length).toBeLessThanOrEqual(2);
    expect(winding.length).toBeGreaterThan(0);
    expect(winding.every((c) => c.orders.length === 0 && !c.human)).toBe(true);
    expect(player.windingDownDay).toBeUndefined();
    // They leave as their trucks come home: leases handed back, owned trucks for sale, then retired.
    w.population!.state = "within";
    runDays(w, 30, ruleBotHook);
    expect(winding.some((c) => c.retiredDay !== undefined)).toBe(true);
    for (const c of winding.filter((x) => x.retiredDay !== undefined)) expect(w.trucksByCompany.get(c.id)!.filter((t) => t.status !== "retired" && t.status !== "parked")).toHaveLength(0);
    w.ledger.assertBalanced();
  });

  it("adds no faucet: with the dial on and the ratio inside its band the world, reserve and all, runs exactly as with it off", () => {
    const live = withLiveLevers(calm);
    const liveNet = buildNetwork(hubs, live); // the network carries the lanes' base rates
    const runWith = (c: EconomyConfig) => {
      const w = createWorld({ cfg: c, net: liveNet, feeds: neutralFeeds, seed: 74 });
      populate(w, { freeOwnerOperators: 40, fleets: 8, brokers: 2 });
      runDays(w, 30, ruleBotHook);
      return w;
    };
    const off = runWith(live);
    const on = runWith(dial({ startDay: 0, windowDays: 7, band: [0, 1e9] }, live));
    expect(on.population!.state).toBe("within");
    expect(on.metrics.days.map((d) => d.reserveFd)).toEqual(off.metrics.days.map((d) => d.reserveFd));
    expect([...on.ledger.totals.entries()]).toEqual([...off.ledger.totals.entries()]);
    expect(on.population!.daily.length).toBe(7);
  });
});

describe("staking locks (Jeff, 2026-11-02): truck prices are the entry fee, a stake earns its discount by its term, and leaving early burns a slash", () => {
  const locks: EconomyConfig = {
    ...calm,
    token: { ...calm.token, staking: { ...calm.token.staking, enabled: true, lockDiscounts: { ...calm.token.staking.lockDiscounts, enabled: true } } },
  };
  const tiered: EconomyConfig = { ...calm, token: { ...calm.token, staking: { ...calm.token.staking, enabled: true } } };

  it("drops the truck and facility tiers: no stake needed past five trucks; the broker licence stake stays", () => {
    const w = createWorld({ cfg: locks, net, feeds: neutralFeeds, seed: 81 });
    const c = carrier(w);
    fund(w, c.id, 500_000);
    for (let i = 0; i < 5; i++) addTruck(w, c, "owned", "workhorse", "van");
    expect(truckCap(w, c)).toBe(locks.company.maxTrucks);
    expect(applyAction(w, c.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false })).toEqual({ ok: true });
    const t = createWorld({ cfg: tiered, net, feeds: neutralFeeds, seed: 81 });
    const d = carrier(t);
    fund(t, d.id, 500_000);
    for (let i = 0; i < 5; i++) addTruck(t, d, "owned", "workhorse", "van");
    expect(applyAction(t, d.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false })).toEqual({ ok: false, reason: "the company is at its truck limit" });
    const b = formCompany(w, { name: "Broker", role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false });
    expect(brokerLicensed(w, b)).toBe(false);
  });

  it("gives the term's discount for the whole term, on running costs and purchases alike, until its budget is spent, and none after", () => {
    const w = createWorld({ cfg: locks, net, feeds: neutralFeeds, seed: 82, keepLedgerEntries: true });
    const c = carrier(w);
    fund(w, c.id, 1_000_000);
    expect(applyAction(w, c.id, { type: "stake_fd", fd: 4_000, months: 12 })).toEqual({ ok: false, reason: "you have to lock at least 5000 FD" });
    expect(applyAction(w, c.id, { type: "stake_fd", fd: 50_000, months: 2 })).toEqual({ ok: false, reason: "a lock runs 1, 3, 6, 12 game months" });
    expect(applyAction(w, c.id, { type: "stake_fd", fd: 100_000, months: 12 })).toEqual({ ok: true });
    const [lock] = activeLocks(w, c);
    expect(lock).toMatchObject({ fd: 100_000, months: 12, rate: 0.12, budgetFd: 24_000, usedFd: 0, endDay: 360 });
    expect(stakeDiscount(w, c)).toBe(0.12);
    // A truck from the NPC dealer: 12% off its price, the saving against the lock's budget.
    const list = dealerPrice(w, { tier: "workhorse", trailer: "van" });
    const before = w.ledger.balance(companyAccount(c.id));
    expect(applyAction(w, c.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false })).toEqual({ ok: true });
    const paid = before - w.ledger.balance(companyAccount(c.id));
    expect(paid).toBeCloseTo(list * 0.88 + salesTaxOn(w, list * 0.88), 2);
    expect(lock!.usedFd).toBeCloseTo(list * 0.12, 2);
    // The budget caps every discount: a minimum lock (budget 1,200) can't buy a truck at the full 12%.
    const w3 = createWorld({ cfg: locks, net, feeds: neutralFeeds, seed: 87, keepLedgerEntries: true });
    const e = carrier(w3);
    fund(w3, e.id, 200_000);
    expect(applyAction(w3, e.id, { type: "stake_fd", fd: 5_000, months: 12 })).toEqual({ ok: true });
    const list3 = dealerPrice(w3, { tier: "flagship", trailer: "reefer" });
    expect(list3 * 0.12).toBeGreaterThan(1_200);
    const before3 = w3.ledger.balance(companyAccount(e.id));
    expect(applyAction(w3, e.id, { type: "buy_asset", tier: "flagship", trailer: "reefer", replaceNpcLease: false })).toEqual({ ok: true });
    expect(before3 - w3.ledger.balance(companyAccount(e.id))).toBeCloseTo(list3 - 1_200 + salesTaxOn(w3, list3 - 1_200), 2);
    expect(activeLocks(w3, e)[0]!.usedFd).toBe(1_200);
    expect(stakeDiscount(w3, e)).toBe(0);
    // Spend the rest of the budget: then no discount, though the lock still runs.
    noteDiscount(w, c, 1e9);
    expect(lock!.usedFd).toBe(24_000);
    expect(stakeDiscount(w, c)).toBe(0);
    // At term end it matures into free stake (no roll asked), and leaves with no slash.
    const w2 = createWorld({ cfg: locks, net, feeds: neutralFeeds, seed: 83, keepLedgerEntries: true });
    const d = carrier(w2);
    fund(w2, d.id, 100_000);
    expect(applyAction(w2, d.id, { type: "stake_fd", fd: 50_000, months: 1 })).toEqual({ ok: true });
    expect(stakeDiscount(w2, d)).toBe(0.03);
    runDays(w2, 31);
    expect(activeLocks(w2, d)).toHaveLength(0);
    expect(stakeDiscount(w2, d)).toBe(0);
    expect(applyAction(w2, d.id, { type: "unstake_fd", fd: 50_000, instant: false })).toEqual({ ok: true });
    expect(w2.ledger.balance("sink:lock_slash")).toBe(0);
  });

  it("burns a slash of twice the discounts taken plus a tenth of the lock when it is left early, and only when asked to break it", () => {
    const w = createWorld({ cfg: locks, net, feeds: neutralFeeds, seed: 84, keepLedgerEntries: true });
    const c = carrier(w);
    fund(w, c.id, 200_000);
    expect(applyAction(w, c.id, { type: "stake_fd", fd: 50_000, months: 3 })).toEqual({ ok: true });
    const [lock] = activeLocks(w, c);
    noteDiscount(w, c, 1_000); // 1,000 FD of discounts taken (the budget is 4% of 50k: 2,000)
    expect(lock!.usedFd).toBe(1_000);
    expect(lockSlash(w, lock!)).toBeCloseTo(2 * 1_000 + 0.1 * 50_000, 6);
    const refused = applyAction(w, c.id, { type: "unstake_fd", fd: 50_000, instant: false });
    expect(refused.ok).toBe(false);
    expect(c.stakedFd).toBe(50_000);
    expect(applyAction(w, c.id, { type: "unstake_fd", fd: 50_000, instant: false, breakLocks: true })).toEqual({ ok: true });
    expect(w.ledger.balance("sink:lock_slash")).toBeCloseTo(7_000, 2);
    expect(c.stakedFd).toBeCloseTo(0, 6);
    expect(c.unstaking.reduce((s, e) => s + e.fd, 0)).toBeCloseTo(43_000, 2); // the rest leaves through the queue
    // Breaking never pays: at any term, with the whole budget taken, the slash exceeds the discount.
    for (const [months, , share] of locks.token.staking.lockDiscounts.terms) {
      const l = { id: 1, fd: 100_000, months, startDay: 0, endDay: 1, rate: 0, budgetFd: 100_000 * share, usedFd: 100_000 * share, roll: false };
      expect(lockSlash(w, l)).toBeGreaterThan(l.usedFd);
    }
    // The slash is a burn: in the circular economy it leaves the cap, unlike the factor's fee.
    expect(CIRCULAR_BURNS.has("sink:lock_slash") && BURN_TAGS.has("sink:lock_slash")).toBe(true);
    const l = new Ledger(true, { enabled: true, capFd: 1_000_000, shares: { reserve: 0.6, pool: 0.025, airdrop: 0.023 } });
    l.post(0, "faucet:npc_shipper", "co:stake:1", 10_000, "load:1");
    l.post(0, "co:stake:1", "sink:lock_slash", 7_000, "lock:1:1");
    expect(l.burned()).toBe(7_000);
    w.ledger.assertBalanced();
  });

  it("breaks locks soonest-ending first until the FD asked for is free, and never unstakes FD still under a lock", () => {
    const w = createWorld({ cfg: locks, net, feeds: neutralFeeds, seed: 86, keepLedgerEntries: true });
    const c = carrier(w);
    fund(w, c.id, 100_000);
    expect(applyAction(w, c.id, { type: "stake_fd", fd: 7_400, months: 3 })).toEqual({ ok: true });
    runDays(w, 1);
    expect(applyAction(w, c.id, { type: "stake_fd", fd: 6_500, months: 3 })).toEqual({ ok: true });
    // 6,000: breaking the first lock frees 7,400 less its slash (740), enough; the second stays, still fully staked.
    expect(applyAction(w, c.id, { type: "unstake_fd", fd: 6_000, instant: true, breakLocks: true })).toEqual({ ok: true });
    expect(activeLocks(w, c)).toHaveLength(1);
    expect(c.stakedFd).toBeCloseTo(13_900 - 740 - 6_000, 2);
    expect(c.stakedFd).toBeGreaterThanOrEqual(6_500 - 0.01); // what is still locked is still staked
    // 1,000 more: only 660 is free, so the second lock breaks too (its slash 650) and the 1,000 leaves.
    expect(applyAction(w, c.id, { type: "unstake_fd", fd: 1_000, instant: true, breakLocks: true })).toEqual({ ok: true });
    expect(activeLocks(w, c)).toHaveLength(0);
    expect(c.stakedFd).toBeCloseTo(7_160 - 650 - 1_000, 2);
    expect(w.ledger.balance("sink:lock_slash")).toBeCloseTo(740 + 650, 2);
    w.ledger.assertBalanced();
  });

  it("changes nothing with the switch off: the tiers gate, and their discounts apply", () => {
    const w = createWorld({ cfg: tiered, net, feeds: neutralFeeds, seed: 85 });
    const c = carrier(w);
    fund(w, c.id, 200_000);
    expect(applyAction(w, c.id, { type: "stake_fd", fd: 20_000, months: 12 })).toEqual({ ok: false, reason: "stakes can't be locked for a term" });
    expect(applyAction(w, c.id, { type: "stake_fd", fd: 20_000 })).toEqual({ ok: true });
    expect(stakeDiscount(w, c)).toBe(0.05);
    expect(truckCap(w, c)).toBe(10);
  });
});

describe("the red team's ledger breaks (2026-11-03): escrows never overdrawn, spend-only FD conserved", () => {
  it("E3-LOCK: locked FD that lands in an account in the red is owed, paid by the next free FD, and never stands above the balance", () => {
    const l = new Ledger(true);
    const total = () => l.lockedSupply() + l.lockDebtSupply();
    // A broker's licence stake of spend-only FD sits in escrow; its cash is 297 in the red (paid out free FD it didn't have).
    l.post(0, "faucet:starting_grant", "co:84", 75_000, "test");
    l.lock("co:84", 75_000);
    l.post(0, "co:84", "co:stake:84", 75_000, "stake:84");
    expect(l.locked("co:stake:84")).toBe(75_000);
    l.post(0, "co:84", "co:7", 297, "payment"); // an overdraft that paid another company free FD
    expect(l.balance("co:84")).toBe(-297);
    expect(l.free("co:7")).toBe(297);
    // The stake comes home: 74,703 of cash, all spend-only, and 297 owed.
    l.post(0, "co:stake:84", "co:84", 75_000, "unstake:84");
    expect(l.balance("co:84")).toBe(74_703);
    expect(l.locked("co:84")).toBe(74_703);
    expect(l.lockDebt("co:84")).toBe(297);
    expect(l.free("co:84")).toBe(0);
    expect(total()).toBe(75_000); // conserved: nothing spend-only turned free
    // The next free FD pays the debt first.
    l.post(0, "faucet:npc_shipper", "co:84", 1_000, "load:1");
    expect(l.locked("co:84")).toBe(75_000);
    expect(l.lockDebt("co:84")).toBe(0);
    expect(l.free("co:84")).toBe(703);
    expect(total()).toBe(75_000);
    // Spending still draws on it first, and the lock never exceeds the balance on the way down.
    l.post(0, "co:84", "sink:fuel", 75_500, "fuel:1");
    expect(l.locked("co:84")).toBeLessThanOrEqual(Math.max(0, l.balance("co:84")));
    expect(l.locked("co:84")).toBe(0);
    l.assertBalanced();
  });

  it("E3-LOCK: a bankruptcy discharges the spend-only FD owed but never frees what is still held", () => {
    const tk: EconomyConfig = { ...calm, token: { ...calm.token, staking: { ...calm.token.staking, enabled: true } } };
    const w = createWorld({ cfg: tk, net, feeds: neutralFeeds, seed: 91 });
    const c = carrier(w);
    const acct = companyAccount(c.id);
    fund(w, c.id, 60_000);
    w.ledger.lock(acct, w.ledger.balance(acct)); // all of it spend-only (an airdrop paid locked, say)
    expect(applyAction(w, c.id, { type: "stake_fd", fd: 50_000 })).toEqual({ ok: true });
    w.ledger.post(w.t, acct, "sink:fuel", w.ledger.balance(acct) + 3_000, "test"); // 3,000 in the red
    startLiquidation(w, c); // the stake comes back to cash for the creditors: 47,000, all of it still spend-only
    expect(w.ledger.balance(acct)).toBeCloseTo(47_000, 2);
    expect(w.ledger.locked(acct)).toBeCloseTo(47_000, 2);
    expect(w.ledger.lockDebt(acct)).toBeCloseTo(3_000, 2);
    restart(w, c);
    expect(w.ledger.locked(acct)).toBeCloseTo(47_000, 2); // a restart is no way to free locked FD
    expect(w.ledger.lockDebt(acct)).toBe(0);
    expect(w.ledger.free(acct)).toBe(0);
    w.ledger.assertBalanced();
  });

  it("E2-EXIT: the unstake queue pays out in cents within its escrow, however the global limit slices it", () => {
    const tight: EconomyConfig = { ...calm, token: { ...calm.token, staking: { ...calm.token.staking, enabled: true, exitLimitPerDay: 0.0137 } } };
    const w = createWorld({ cfg: tight, net, feeds: neutralFeeds, seed: 92 });
    const cs = [carrier(w, "A"), carrier(w, "B"), carrier(w, "C")];
    const odd = [12_345.678, 9_876.543, 31_415.926];
    cs.forEach((c, i) => {
      fund(w, c.id, 100_000);
      expect(applyAction(w, c.id, { type: "stake_fd", fd: odd[i]! })).toEqual({ ok: true });
    });
    cs.forEach((c, i) => expect(applyAction(w, c.id, { type: "unstake_fd", fd: odd[i]! / 3, instant: false })).toEqual({ ok: true }));
    cs.forEach((c) => expect(applyAction(w, c.id, { type: "unstake_fd", fd: 1_234.567, instant: false })).toEqual({ ok: true }));
    expect(applyAction(w, cs[0]!.id, { type: "unstake_fd", fd: 777.777, instant: true })).toEqual({ ok: true });
    for (let d = 0; d < 90; d++) {
      runDays(w, 1);
      for (const c of cs) expect(w.ledger.balance(exitAccount(c.id))).toBeGreaterThanOrEqual(0);
    }
    for (const c of cs) {
      expect(c.unstaking).toEqual([]);
      expect(w.ledger.balance(exitAccount(c.id))).toBe(0);
      expect(w.ledger.balance(stakeAccount(c.id))).toBeCloseTo(c.stakedFd, 6); // the stake and its account agree to the cent
    }
    w.ledger.assertBalanced();
  });
});

import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, type EconomyConfig } from "@lanes/config";
import { applyAction, bridgeAccount, buyFeeRate, companyAccount, dailyBridge, dailyBuyback, encodeWorld, EXCHANGE_ACCOUNT, fdPriceUsd, priceBand, quoteBuyFd, type Company, type World } from "../src/index.js";
import { BASE, cash, company, DAY, EMPTY_SIDE, expectCapWhole, FEES, fund, launchBare, launchWithBid, LIVE, without, world } from "./token-keys-world.js";

/** A pool with one side empty (token.exchange.emptySide): what the buyback gets, and when a buy and an order to sell are refused. */
const ON = applyLevers(BASE, { [EMPTY_SIDE]: true });
const AT_ONCE = { "token.bridge.enabled": false }; // a sale settles at once
const pool = (w: World): number => w.ledger.balance(EXCHANGE_ACCOUNT);
const ok = { ok: true };
const no = (reason: string) => ({ ok: false, reason });
const NO_DOLLARS = no("FD can't be sold yet: the pool holds no dollars to pay for it");
const NO_FD = no("the pool has no FD to sell right now");

/** The treasury buys FD back for `usd` dollars today. */
function buyback(w: World, usd: number): void {
  w.token.treasury.usd += usd;
  w.token.treasury.buybackQueueUsd = w.token.treasury.dailyBuybackUsd = usd;
  dailyBuyback(w);
}
const buy = (w: World, c: Company, usd: number) => applyAction(w, c.id, { type: "buy_fd", usd });
const sell = (w: World, c: Company, fd: number) => applyAction(w, c.id, { type: "sell_fd", fd });
/** A company with free FD and dollars, after the launch. */
function holder(w: World, name = "Alder"): Company {
  const c = company(w, name);
  fund(w, c, 50_000);
  c.usd.wallet = 1_000;
  return c;
}

describe("the key", () => {
  it("is off in the base config and in the live levers", () => {
    for (const cfg of [economyConfig, LIVE] as EconomyConfig[]) expect(cfg.token.exchange.emptySide).toEqual({ enabled: false });
  });
});

describe("the daily buyback after a launch with no bids and no dollars", () => {
  it("off, and in a config without the key: it gets what the pool's formula gives, as before", () => {
    const texts = [BASE, without(BASE)].map((cfg) => {
      const w = world(cfg);
      launchBare(w);
      const had = pool(w);
      expect(had).toBe(cfg.token.launch.liquidityFd);
      const formula = had - (w.token.poolUsd * had) / (w.token.poolUsd + 10);
      buyback(w, 10);
      expect([pool(w), w.token.poolUsd, w.token.treasury.buybackFd, w.token.treasury.buybackUsd]).toEqual([had - formula, 10, formula, 10]);
      expect(w.ledger.balance("sink:buyback")).toBe(formula);
      expectCapWhole(w);
      return encodeWorld(w);
    });
    expect(texts[0] === texts[1]).toBe(true);
  });

  it("on: it gets its dollars over the floor, the pool keeps the rest of its FD and gains the dollars, day after day", () => {
    const w = world(ON);
    launchBare(w);
    const floor = w.token.floorUsd;
    const had = pool(w);
    for (let d = 1; d <= 3; d++) {
      buyback(w, 10);
      expect(pool(w)).toBeCloseTo(had - (d * 10) / floor, 6);
      expect([w.token.poolUsd, w.token.treasury.buybackUsd, w.token.treasury.usd]).toEqual([10 * d, 10 * d, 0]);
      expect(w.token.treasury.buybackFd).toBeCloseTo((d * 10) / floor, 6);
      expect(w.ledger.balance("sink:buyback")).toBeCloseTo((d * 10) / floor, 6);
      expectCapWhole(w);
    }
  });

  it("on: it gets what a player's buy of the same dollars, the buy fee apart, would bring", () => {
    for (const inPool of [0, 40_000, 400_000]) {
      const w = world(ON);
      launchBare(w);
      w.token.poolUsd = inPool;
      const usd = 100;
      const player = quoteBuyFd(w, usd / (1 - buyFeeRate(w, usd)));
      const had = pool(w);
      buyback(w, usd);
      expect(had - pool(w)).toBeCloseTo(player, 2);
    }
  });

  it("on, with the pool's price over the floor: the formula's amount, as with the key off", () => {
    const got = [BASE, ON].map((cfg) => {
      const w = world(cfg);
      launchBare(w);
      w.token.poolUsd = 400_000; // 25,000,000 FD at $0.016, over the $0.01 floor
      expect(fdPriceUsd(w)).toBeGreaterThan(w.token.floorUsd);
      buyback(w, 100);
      return encodeWorld(w);
    });
    expect(got[1] === got[0]).toBe(true);
  });
});

describe("a buy the pool has no FD for", () => {
  /** A launched world whose pool holds dollars and `left` FD. */
  function bought(cfg: EconomyConfig, left = 0): { w: World; c: Company } {
    const w = world(cfg);
    launchBare(w);
    const c = holder(w);
    w.token.poolUsd = 10;
    w.ledger.post(w.t, EXCHANGE_ACCOUNT, "sink:buyback", pool(w) - left, "test");
    return { w, c };
  }

  it("on: it is refused and nothing moves", () => {
    const { w, c } = bought(ON);
    const before = encodeWorld(w);
    expect(buy(w, c, 100)).toEqual(NO_FD);
    expect([c.usd.wallet, c.usd.in, w.token.poolUsd, w.token.treasury.usd, cash(w, c)]).toEqual([1_000, 0, 10, 0, 50_000]);
    expect(encodeWorld(w) === before).toBe(true);
  });

  it("on: a buy that brings less than 0.01 FD is refused, and a larger one in the same pool goes through", () => {
    const { w, c } = bought(ON, 1);
    expect(quoteBuyFd(w, 0.05)).toBeLessThan(0.01);
    expect(buy(w, c, 0.05)).toEqual(no("that many dollars buy less than 0.01 FD right now"));
    expect([c.usd.wallet, w.token.poolUsd, pool(w)]).toEqual([1_000, 10, 1]);
    expect(buy(w, c, 5)).toEqual(ok);
    expect(cash(w, c)).toBeGreaterThan(50_000.3);
    expect(c.usd.wallet).toBe(995);
  });

  it("off, and in a config without the key: the order is filled at the pool's quote, as before", () => {
    const texts = [BASE, without(BASE)].map((cfg) => {
      const { w, c } = bought(cfg);
      const quote = quoteBuyFd(w, 100);
      expect(buy(w, c, 100)).toEqual(ok);
      expect([c.usd.wallet, cash(w, c)]).toEqual([900, 50_000 + quote]);
      expect(w.token.poolUsd).toBeCloseTo(10 + 100 * (1 - cfg.token.exchange.buyFeePct), 9);
      return encodeWorld(w);
    });
    expect(texts[1] === texts[0]).toBe(true);
  });

  /** A launch with a bid and the daily price band on, and `left` FD in a pool that holds dollars. */
  function banded(cfg: EconomyConfig, left: number): { w: World; c: Company } {
    const w = world(applyLevers(cfg, { "token.exchange.priceBand.enabled": true }));
    const seed = launchWithBid(w);
    const c = holder(w);
    w.ledger.post(w.t, EXCHANGE_ACCOUNT, companyAccount(seed.id), pool(w) - left, "test");
    return { w, c };
  }

  it("on, with the daily price band: a buy cut to the band that brings less than 0.01 FD is refused and the world is as it was", () => {
    // The day's first order, and one after the day's opening price was taken.
    for (const first of [true, false]) {
      const { w, c } = banded(ON, 0.1);
      if (!first) expect(priceBand(w)).not.toBeNull();
      const before = encodeWorld(w);
      expect(quoteBuyFd(w, 200)).toBeGreaterThan(0.01); // the whole order would bring more: the cut is what brings it under
      expect(buy(w, c, 200)).toEqual(no("that many dollars buy less than 0.01 FD right now"));
      expect([w.token.bandClips, c.usd.wallet, pool(w)]).toEqual([0, 1_000, 0.1]);
      expect(encodeWorld(w) === before).toBe(true);
    }
  });

  it("with the daily price band, a buy cut to it and filled is counted once, the same with the key on, off and not there", () => {
    const texts = [BASE, ON, without(BASE)].map((cfg) => {
      const { w, c } = banded(cfg, 100);
      expect(buy(w, c, 200)).toEqual(ok);
      expect([w.token.bandClips, c.usd.wallet > 800, cash(w, c) > 50_000]).toEqual([1, true, true]);
      return encodeWorld(w);
    });
    expect([texts[1] === texts[0], texts[2] === texts[0]]).toEqual([true, true]);
  });

  it("on, at a launch with no dollars: a buy goes through at the floor, as with the key off", () => {
    const got = [BASE, ON].map((cfg) => {
      const w = world(cfg);
      launchBare(w);
      const c = holder(w);
      expect(buy(w, c, 100)).toEqual(ok);
      expect(cash(w, c) - 50_000).toBeCloseTo((100 * (1 - cfg.token.exchange.buyFeePct)) / w.token.floorUsd, 2);
      return encodeWorld(w);
    });
    expect(got[1] === got[0]).toBe(true);
  });
});

describe("an order to sell while the pool holds no dollars", () => {
  /** Through the bridge, at once with the bridge off, and from a wallet outside the game. */
  const PATHS = [["the bridge", {}, false], ["at once", AT_ONCE, false], ["an outside wallet", {}, true]] as const;

  it("on: it is refused on every path and no FD moves; once a buy has brought dollars it goes through", () => {
    for (const [path, levers, outside] of PATHS) {
      const w = world(applyLevers(ON, levers));
      launchBare(w);
      const c = holder(w);
      if (outside) c.onChain = true;
      const before = encodeWorld(w);
      expect(sell(w, c, 1_000), path).toEqual(NO_DOLLARS);
      expect([cash(w, c), w.ledger.balance(bridgeAccount(c.id)), c.withdrawals, w.token.bridge.requestedFd]).toEqual([50_000, 0, [], 0]);
      expect(encodeWorld(w) === before).toBe(true);
      const buyer = holder(w, "Birch");
      expect(buy(w, buyer, 500)).toEqual(ok);
      expect(sell(w, c, 1_000), path).toEqual(ok);
      expect(cash(w, c)).toBeCloseTo(49_000, 2);
      expectCapWhole(w);
    }
  });

  it("on: under a cent counts as none, a cent doesn't", () => {
    const w = world(ON);
    launchBare(w);
    const c = holder(w);
    w.token.poolUsd = 0.009;
    expect(sell(w, c, 1_000)).toEqual(NO_DOLLARS);
    w.token.poolUsd = 0.01;
    expect(sell(w, c, 1_000)).toEqual(ok);
  });

  it("on: a company that hasn't filed its authority is told the same, before it is asked to file", () => {
    const w = world(applyLevers(FEES, { [EMPTY_SIDE]: true }));
    launchBare(w);
    const c = company(w, "Cedar", true);
    fund(w, c, 50_000);
    expect(sell(w, c, 1_000)).toEqual(NO_DOLLARS);
    w.token.poolUsd = 100;
    expect(sell(w, c, 1_000)).toEqual(no("file your authority first: FD can be sold only once it's filed"));
  });

  it("on: a request already waiting is left as it is, and clears once the pool has dollars", () => {
    const w = world(ON);
    launchBare(w);
    const c = holder(w);
    w.token.poolUsd = 100;
    expect(sell(w, c, 1_000)).toEqual(ok);
    const waiting = structuredClone(c.withdrawals);
    w.token.poolUsd = 0;
    w.t += 40 * DAY;
    dailyBridge(w);
    expect(c.withdrawals).toEqual(waiting);
    expect(w.ledger.balance(bridgeAccount(c.id))).toBe(1_000);
    w.token.poolUsd = 100_000;
    w.t += DAY;
    dailyBridge(w);
    expect(c.withdrawals).toEqual([]);
    expect(c.usd.out).toBeGreaterThan(0);
    expectCapWhole(w);
  });

  it("off, and in a config without the key: the bridge takes the request, and a sale at once is answered as before", () => {
    for (const cfg of [BASE, without(BASE)]) {
      const w = world(cfg);
      launchBare(w);
      const c = holder(w);
      expect(sell(w, c, 1_000)).toEqual(ok);
      expect([cash(w, c), w.ledger.balance(bridgeAccount(c.id)), c.withdrawals.length]).toEqual([49_000, 1_000, 1]);
      const now = world(applyLevers(cfg, AT_ONCE));
      launchBare(now);
      expect(sell(now, holder(now), 1_000)).toEqual(no("the market can't pay even a cent for that"));
    }
  });
});

describe("a launch with bids at the auction", () => {
  it("has no floor and dollars in the pool: buybacks, buys and sales are the same with the key on, off and not there", () => {
    const texts = [BASE, ON, without(BASE)].map((cfg) => {
      const w = world(cfg);
      launchWithBid(w);
      const [a, b] = [holder(w, "Dogwood"), holder(w, "Elm")];
      for (let d = 0; d < 40; d++) {
        if (d % 7 === 0) expect(buy(w, a, 20)).toEqual(ok);
        if (d % 9 === 0) expect(sell(w, b, 500)).toEqual(ok);
        w.t += DAY;
        dailyBridge(w);
        buyback(w, 3);
      }
      expect(b.usd.out).toBeGreaterThan(0);
      expect(w.token.treasury.buybackFd).toBeGreaterThan(0);
      expect(w.ledger.balance(companyAccount(a.id))).toBeGreaterThan(50_000);
      expectCapWhole(w);
      return encodeWorld(w);
    });
    expect([texts[1] === texts[0], texts[2] === texts[0]]).toEqual([true, true]);
  });
});

import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, type EconomyConfig } from "@lanes/config";
import {
  applyAction, dailyFees, dayOf, encodeWorld, EXCHANGE_ACCOUNT, fdPriceUsd, feeBillPay, feeClosed, feeComebackPay, feeDueUsd, feeFdFor, feeFileUsd, feeNextDraw, feePriceUsd, feeRecord, proPriceUsd,
  type Company, type World,
} from "../src/index.js";
import { BASE, cash, company, DAY, FEES, FLOOR_PRICE, fund, launchBare, launchWithBid, LIVE, without, world } from "./token-keys-world.js";

/** The least price an FD paid for a fee counts at once the token is live (token.fees.floorPriceUsd). */
const FLOOR = 0.002;
const floored = (cfg: EconomyConfig, usd = FLOOR): EconomyConfig => applyLevers(cfg, { [FLOOR_PRICE]: usd });
const ok = { ok: true };
const pay = (w: World, c: Company, extra: Partial<{ file: boolean; prepayWeeks: number; pro: boolean }> = {}) => applyAction(w, c.id, { type: "pay_fee", in: "fd", ...extra });
/** What an order takes from the company's cash. */
function takes(w: World, c: Company, order: () => unknown): number {
  const before = cash(w, c);
  expect(order()).toEqual(ok);
  return Math.round((before - cash(w, c)) * 100) / 100;
}
/** A person's carrier with plenty of FD. */
function payer(w: World, fd = 400_000): Company {
  const c = company(w, "Alder", true);
  fund(w, c, fd);
  return c;
}
/** Sets the pool's dollars so an FD is worth `usd` in it. */
const priceAt = (w: World, usd: number): void => void (w.token.poolUsd = usd * w.ledger.balance(EXCHANGE_ACCOUNT));
/** The fees' step at each day's end, from today to `to`. */
function days(w: World, to: number): void {
  for (let d = dayOf(w.t, w.cfg); d <= to; d++) {
    w.t = (d + 1) * DAY - 1;
    dailyFees(w, d);
  }
}

describe("the key", () => {
  it("is 0 in the base config and in the live levers", () => {
    for (const cfg of [economyConfig, LIVE] as EconomyConfig[]) expect(cfg.token.fees.floorPriceUsd).toBe(0);
  });
});

describe("the price a fee is counted at", () => {
  it("live, with the pool's price under the floor: the floor, so a $5 bill is $5 over it", () => {
    const w = world(floored(FEES));
    launchBare(w);
    w.token.poolUsd = 10; // 25,000,000 FD at $0.0000004
    expect(fdPriceUsd(w)).toBeLessThan(FLOOR);
    expect([feePriceUsd(w), feeFdFor(w, 5)]).toEqual([FLOOR, 5 / FLOOR]);
  });

  it("live, with the pool's price at the floor or over it: the pool's, as with the key at 0 and not there", () => {
    for (const price of [FLOOR, 0.005, 0.03]) {
      const got = [FEES, floored(FEES), without(FEES)].map((cfg) => {
        const w = world(cfg);
        launchBare(w);
        priceAt(w, price);
        expect(feePriceUsd(w)).toBeCloseTo(price, 12);
        return [feePriceUsd(w), feeFdFor(w, 5)];
      });
      expect([got[1], got[2]]).toEqual([got[0], got[0]]);
    }
  });

  it("live, at 0 and in a config without the key: the pool's price, however low", () => {
    for (const cfg of [FEES, without(FEES)]) {
      const w = world(cfg);
      launchBare(w);
      w.token.poolUsd = 10;
      expect(feePriceUsd(w)).toBe(fdPriceUsd(w));
      expect(feeFdFor(w, 5)).toBeCloseTo(5 / fdPriceUsd(w), 2);
    }
  });

  it("live, with no dollars in the pool: the launch's price or the last one counted, or the floor where that is more", () => {
    const at = (cfg: EconomyConfig, last?: number): number => {
      const w = world(cfg);
      launchBare(w);
      if (last !== undefined) w.fees = { ...w.fees!, lastPriceUsd: last };
      return feePriceUsd(w);
    };
    const launch = FEES.token.launch.priceUsd;
    expect([at(FEES), at(floored(FEES)), at(floored(FEES, 0.05))]).toEqual([launch, launch, 0.05]);
    expect([at(FEES, 0.0001), at(floored(FEES), 0.0001), at(floored(FEES), 0.03)]).toEqual([0.0001, FLOOR, 0.03]);
  });

  it("before the launch: what it is without the key, though the floor is higher", () => {
    const got = [FEES, floored(FEES, 0.5), without(FEES)].map((cfg) => {
      const w = world(cfg);
      const c = payer(w);
      expect(takes(w, c, () => pay(w, c, { file: true }))).toBe(Math.round((FEES.token.fees.authorityUsd / 0.01) * 100) / 100);
      return [feePriceUsd(w), feeFdFor(w, 5), w.fees!.lastPriceUsd, cash(w, c), encodeWorld(w)];
    });
    expect(got[0]!.slice(0, 2)).toEqual([0.01, 500]);
    expect([got[1], got[2]]).toEqual([got[0], got[0]]);
  });
});

describe("what is paid at the floor", () => {
  /** A launched world with a few dollars in the pool, its FD price far under the floor, and a person's carrier in it. */
  function thin(levers: Record<string, unknown> = {}): { w: World; c: Company } {
    const w = world(applyLevers(floored(FEES), levers));
    launchBare(w);
    w.token.poolUsd = 10;
    return { w, c: payer(w) };
  }
  const K = FEES.token.fees;

  it("the filing with its interest, a bill due, weeks paid ahead and Pro each take their dollars over the floor", () => {
    const { w, c } = thin({ "token.pro.enabled": true });
    days(w, 27); // the first week's bill falls due
    expect(feeDueUsd(w, c)).toBe(K.weekUsd);
    expect(feeBillPay(w, c)).toMatchObject({ usd: 5, fd: 5 / FLOOR, fromFd: 5 / FLOOR, fromWalletUsd: 0, now: true });
    expect(takes(w, c, () => pay(w, c))).toBe(5 / FLOOR);
    expect(w.fees!.lastPriceUsd).toBe(FLOOR); // the price it was counted at
    const file = feeFileUsd(w, c);
    expect(file).toBeGreaterThan(K.authorityUsd); // the interest since its first day
    expect(takes(w, c, () => pay(w, c, { file: true }))).toBeCloseTo(file / FLOOR, 1);
    expect(feeRecord(w, c)!.auth).toBe(true);
    expect(takes(w, c, () => pay(w, c, { prepayWeeks: 4 }))).toBeCloseTo((4 * 5 * (1 - K.prepay.discountPct / 100)) / FLOOR, 2);
    expect(takes(w, c, () => pay(w, c, { pro: true }))).toBeCloseTo(proPriceUsd(w) / FLOOR, 2);
  });

  it("a bill taken from the cash at the day's end, and the draw shown before it", () => {
    const { w, c } = thin({ "token.fees.dueFromCash": true });
    days(w, 26);
    expect(feeNextDraw(w, c)).toMatchObject({ day: 28, usd: 5, fromCashUsd: 5, fromCashFd: 5 / FLOOR, covered: true });
    const before = cash(w, c);
    days(w, 27);
    expect(before - cash(w, c)).toBeCloseTo(5 / FLOOR, 6);
    expect(feeRecord(w, c)).toMatchObject({ weeksPaid: 1, dueUsd: 0 });
  });

  it("a comeback: the FD it holds counts at the floor, and the wallet pays the rest", () => {
    const { w, c } = thin();
    for (let d = dayOf(w.t, w.cfg); !feeClosed(w, c); d++) {
      expect(d).toBeLessThan(200);
      days(w, d);
    }
    expect(feeDueUsd(w, c)).toBe(0);
    fund(w, c, 1_000);
    c.usd.wallet = 100;
    const quote = feeComebackPay(w, c)!;
    expect(quote.fd).toBeCloseTo(quote.usd / FLOOR, 2);
    const own = cash(w, c);
    expect(own).toBeGreaterThanOrEqual(1_000);
    expect([quote.now, quote.fromFd]).toEqual([true, own]);
    expect(quote.fromWalletUsd).toBeCloseTo(quote.usd - own * FLOOR, 1);
    expect(pay(w, c)).toEqual(ok);
    expect(100 - c.usd.wallet).toBeCloseTo(quote.fromWalletUsd, 6);
    expect(cash(w, c)).toBeCloseTo(0, 6);
  });

  it("with the pool's price over the floor the same orders leave the same world as with the key at 0", () => {
    const texts = [FEES, floored(FEES), without(FEES)].map((cfg) => {
      const w = world(cfg);
      launchWithBid(w);
      expect(fdPriceUsd(w)).toBeGreaterThan(FLOOR);
      const c = payer(w);
      days(w, 27);
      for (const extra of [{}, { file: true }, { prepayWeeks: 2 }]) expect(pay(w, c, extra)).toEqual(ok);
      return encodeWorld(w);
    });
    expect([texts[1] === texts[0], texts[2] === texts[0]]).toEqual([true, true]);
  });
});

describe("with the fees off", () => {
  it("the key changes nothing in a launched world", () => {
    const texts = [BASE, floored(BASE)].map((cfg) => {
      const w = world(cfg);
      launchBare(w);
      days(w, 30);
      return encodeWorld(w);
    });
    expect(texts[1] === texts[0]).toBe(true);
  });
});

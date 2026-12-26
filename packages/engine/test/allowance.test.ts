import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, gameRunConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  allowanceFd,
  allowancePerMile,
  applyAction,
  companyAccount,
  createWorld,
  dailyAllowance,
  dailyBridge,
  decodeWorld,
  encodeWorld,
  EXCHANGE_ACCOUNT,
  formCompany,
  genesisShares,
  haulOdometer,
  haulPot,
  HAUL_POT,
  launchFeeRate,
  launchTaxRate,
  launchToken,
  noteDelivery,
  quoteSale,
  quoteSaleFee,
  reserveFactor,
  saleRatesDay,
  stepHour,
  weeklyVest,
  type Company,
  type Load,
  type Truck,
  type World,
} from "@lanes/engine";
import { testLoad } from "./engine-kit.js";
import { liveBefore20261226 } from "./live-before-2026-12-26.js";

/**
 * The selling allowance (token.exchange.allowance; allowance.ts): each loaded mile delivered adds to what the company may
 * sell at the normal fee; a sale beyond it pays the penalty, whose part above the normal fee goes to the haul pot, paid to
 * people's carriers by the loaded mile. And circular.teamToReserve: the team's share of the cap is the reserve's.
 */
const BASE = applyLevers(economyConfig, {
  "breakdowns.per1000MiNew": 0,
  "seasonClose.enabled": false,
  "token.enabled": true,
  "token.exchange.dailySellShareOfPool": 0,
});
const net = buildNetwork(hubs, BASE);
const ON = applyLevers(BASE, { "token.exchange.allowance.enabled": true, "token.exchange.allowance.rampMiles": 1_000 });
const K = ON.token.exchange.allowance;
const DAY = ON.time.gameMinutesPerDay;

const world = (cfg: EconomyConfig, seed = 11): World => createWorld({ cfg, net, feeds: neutralFeeds, seed });
function company(w: World, name: string, human = true, role: "carrier" | "broker" = "carrier"): Company {
  return formCompany(w, { name, role, homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human });
}
const van = (w: World, c: Company): Truck => addTruck(w, c, "owned", "workhorse", "van");
const fund = (w: World, c: Company, fd: number) => w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), fd, "test");
let lane = 0;
const load = (w: World, miles: number): Load => testLoad(w, { id: lane++, origin: 0, dest: 1, miles });
/** A launched world: one funded company keeps the pool's float, so the launch has something to price. */
function launched(cfg: EconomyConfig): World {
  const w = world(cfg);
  const seed = company(w, "Seed", false);
  fund(w, seed, 200_000);
  seed.milesTotal = 1_000;
  launchToken(w);
  return w;
}
/** The exchange's normal fee rate for a sale of `fd` now (no launch fee, no frequency part in these worlds). */
function normalRate(w: World, fd: number): number {
  const k = w.cfg.token.exchange;
  const pool = w.ledger.balance(EXCHANGE_ACCOUNT);
  return Math.min(k.sellFeeMax, k.sellFeePct + k.sellFeePerImpact * (fd / (pool + fd)));
}
const burnedFee = (w: World) => w.ledger.balance("sink:exchange_fee");

describe("the switches", () => {
  it("are off in the base config and on in the live levers, off under the levers before 2026-12-26 and in a game-run world", () => {
    for (const [cfg, on] of [[economyConfig, false], [withLiveLevers(), true], [liveBefore20261226(), false], [gameRunConfig(), false]] as const) {
      expect(cfg.token.exchange.allowance).toEqual({ enabled: on, perMile: 1, rampMiles: 100_000, beforeLaunch: 0, penaltyPct: 0.9, payEveryDays: 7 });
      expect(cfg.token.circular.teamToReserve).toBe(on);
    }
  });

  it("off: a populated world's days write nothing for the rule and post nothing to the pot", () => {
    const w = createWorld({ cfg: BASE, net, feeds: neutralFeeds, seed: 5 });
    populate(w, { freeOwnerOperators: 30, fleets: 4, brokers: 4 });
    for (let h = 0; h < 10 * 24; h++) stepHour(w, ruleBotHook);
    expect(w.companies.some((c) => c.delivered > 0)).toBe(true);
    expect(w.allowance).toBeUndefined();
    expect(w.ledger.balance(HAUL_POT)).toBe(0);
    expect(encodeWorld(w)).not.toContain("allowance");
  });
});

describe("the odometer and the allowance", () => {
  it("a load adds its loaded miles over the trucks in service, and its miles at the ramp of the odometer before it", () => {
    const w = launched(ON);
    const c = company(w, "Alder");
    const [a] = [van(w, c), van(w, c)];
    expect(haulOdometer(w, c)).toBe(0);
    expect(allowancePerMile(w, c)).toBe(0); // zero miles: the ramp is at 0
    noteDelivery(w, c, a, load(w, 800), false);
    expect(haulOdometer(w, c)).toBe(400); // two trucks
    expect(allowanceFd(w, c)).toBe(0); // the first load ramps from 0
    noteDelivery(w, c, a, load(w, 600), false);
    expect(haulOdometer(w, c)).toBe(700);
    expect(allowanceFd(w, c)).toBeCloseTo(600 * (400 / 1_000), 9);
    noteDelivery(w, c, a, load(w, 1_000), false);
    expect(allowanceFd(w, c)).toBeCloseTo(240 + 1_000 * 0.7, 9);
    // Past rampMiles each loaded mile adds perMile.
    noteDelivery(w, c, a, load(w, 1_000), false);
    expect(haulOdometer(w, c)).toBe(1_700);
    expect(allowanceFd(w, c)).toBeCloseTo(940 + 1_000, 9);
    expect(allowancePerMile(w, c)).toBe(K.perMile);
  });

  it("a retired truck doesn't count among the trucks in service; a spoiled load and another company's truck add nothing", () => {
    const w = launched(ON);
    const c = company(w, "Birch");
    const other = company(w, "Cedar");
    const [a, b] = [van(w, c), van(w, c)];
    b.status = "retired";
    noteDelivery(w, c, a, load(w, 500), false);
    expect(haulOdometer(w, c)).toBe(500);
    noteDelivery(w, c, a, load(w, 500), true);
    expect(haulOdometer(w, c)).toBe(500);
    noteDelivery(w, other, a, load(w, 500), false);
    expect(haulOdometer(w, other)).toBe(0);
  });

  it("before the token launches a mile adds beforeLaunch of the allowance (0 by default), and the odometer still runs", () => {
    const w = world(ON);
    const c = company(w, "Dogwood");
    const t = van(w, c);
    for (let i = 0; i < 3; i++) noteDelivery(w, c, t, load(w, 1_000), false);
    expect(haulOdometer(w, c)).toBe(3_000);
    expect(allowanceFd(w, c)).toBe(0);
    const half = world(applyLevers(ON, { "token.exchange.allowance.beforeLaunch": 0.5 }));
    const d = company(half, "Elm");
    const u = van(half, d);
    for (let i = 0; i < 3; i++) noteDelivery(half, d, u, load(half, 1_000), false);
    expect(allowanceFd(half, d)).toBeCloseTo(0.5 * 1_000 + 0.5 * 1_000, 9); // ramp 0, then 1, then 1
  });
});

describe("a sale", () => {
  it("at zero miles pays the penalty on all of it; the part above the normal fee goes to the pot, the rest is burned", () => {
    const w = launched(ON);
    const c = company(w, "Fir");
    const start = w.ledger.balance(companyAccount(c.id));
    fund(w, c, 1_000);
    const n = normalRate(w, 1_000);
    expect(quoteSaleFee(w, c, 1_000)).toBeCloseTo(K.penaltyPct, 12);
    expect(quoteSaleFee(w, c, 0)).toBe(K.penaltyPct);
    const burned0 = burnedFee(w);
    expect(applyAction(w, c.id, { type: "sell_fd", fd: 1_000 })).toEqual({ ok: true });
    const normalFee = Math.round(1_000 * n * 100) / 100;
    expect(w.ledger.balance(HAUL_POT)).toBeCloseTo(900 - normalFee, 2);
    expect(burnedFee(w) - burned0).toBeCloseTo(normalFee, 2);
    expect(w.ledger.balance(companyAccount(c.id))).toBeCloseTo(start, 2);
    expect(w.allowance!.totals.penaltyFd).toBeCloseTo(900 - normalFee, 2);
  });

  it("larger than the allowance: the normal fee on the part inside it, the penalty on the rest; what it used comes off", () => {
    const w = launched(ON);
    const c = company(w, "Ginkgo");
    const t = van(w, c);
    noteDelivery(w, c, t, load(w, 1_000), false); // ramps the odometer to rampMiles
    noteDelivery(w, c, t, load(w, 300), false);
    expect(allowanceFd(w, c)).toBeCloseTo(300, 9);
    fund(w, c, 1_000);
    const n = normalRate(w, 1_000);
    const rate = (300 * n + 700 * K.penaltyPct) / 1_000;
    expect(quoteSaleFee(w, c, 1_000)).toBeCloseTo(rate, 12);
    expect(quoteSaleFee(w, c, 200)).toBeCloseTo(normalRate(w, 200), 12); // inside it: the normal fee
    const q = quoteSale(w, c, 1_000); // and its parts
    expect(q.rate).toBe(quoteSaleFee(w, c, 1_000));
    expect(q.normalRate).toBeCloseTo(n, 12);
    expect(q.penaltyRate).toBe(K.penaltyPct);
    expect(q.insideFd).toBeCloseTo(300, 9);
    const before = w.ledger.balance(companyAccount(c.id));
    expect(applyAction(w, c.id, { type: "sell_fd", fd: 1_000 })).toEqual({ ok: true });
    const fee = Math.round(1_000 * rate * 100) / 100;
    expect(w.ledger.balance(HAUL_POT)).toBeCloseTo(fee - Math.round(1_000 * n * 100) / 100, 2);
    expect(before - w.ledger.balance(companyAccount(c.id))).toBeCloseTo(1_000, 2);
    expect(allowanceFd(w, c)).toBe(0);
    expect(w.allowance!.totals.usedFd).toBeCloseTo(300, 9);
  });

  it("inside the allowance pays the normal fee and nothing goes to the pot", () => {
    const w = launched(ON);
    const c = company(w, "Hazel");
    const t = van(w, c);
    noteDelivery(w, c, t, load(w, 1_000), false);
    noteDelivery(w, c, t, load(w, 2_000), false);
    fund(w, c, 500);
    const burned0 = burnedFee(w);
    const n = normalRate(w, 500);
    expect(applyAction(w, c.id, { type: "sell_fd", fd: 500 })).toEqual({ ok: true });
    expect(burnedFee(w) - burned0).toBeCloseTo(Math.round(500 * n * 100) / 100, 2);
    expect(w.ledger.balance(HAUL_POT)).toBe(0);
    expect(allowanceFd(w, c)).toBeCloseTo(1_500, 9);
  });

  it("replaces the calendar's early-sale tax, and bought FD pays the penalty too", () => {
    const taxed = applyLevers(ON, { "token.exchange.launchTax.enabled": true, "token.exchange.launchTax.boughtExempt": true });
    const w = launched(taxed);
    const c = company(w, "Ivy");
    const t = van(w, c);
    noteDelivery(w, c, t, load(w, 1_000), false);
    noteDelivery(w, c, t, load(w, 400), false);
    c.boughtFdOpen = 1_000;
    const n = normalRate(w, 1_000);
    // The calendar's tax would be 75% on all of it but the bought FD; here 400 pay the normal fee and 600 the penalty.
    expect(quoteSaleFee(w, c, 1_000)).toBeCloseTo((400 * n + 600 * K.penaltyPct) / 1_000, 12);
    const off = launched(applyLevers(taxed, { "token.exchange.allowance.enabled": false }));
    const d = company(off, "Juniper");
    d.boughtFdOpen = 1_000;
    expect(quoteSaleFee(off, d, 1_000)).toBeCloseTo(normalRate(off, 1_000), 12);
  });

  it("a brokerage sells on its carrier's allowance and uses it", () => {
    const w = launched(ON);
    const c = company(w, "Kauri");
    const b = company(w, "Kauri Logistics", true, "broker");
    b.partnerId = c.id;
    const t = van(w, c);
    noteDelivery(w, c, t, load(w, 1_000), false);
    noteDelivery(w, c, t, load(w, 800), false);
    expect(allowanceFd(w, b)).toBeCloseTo(800, 9);
    expect(haulOdometer(w, b)).toBe(haulOdometer(w, c));
    fund(w, b, 500);
    expect(applyAction(w, b.id, { type: "sell_fd", fd: 500 })).toEqual({ ok: true });
    expect(w.ledger.balance(HAUL_POT)).toBe(0);
    expect(allowanceFd(w, c)).toBeCloseTo(300, 9);
    // A brokerage with no carrier reads its own (none).
    const lone = company(w, "Larch Logistics", true, "broker");
    expect(allowanceFd(w, lone)).toBe(0);
  });

  it("through the bridge: the sale clears after its timer at the rates of the day it clears", () => {
    const w = launched(applyLevers(ON, { "token.bridge.enabled": true }));
    const c = company(w, "Maple");
    fund(w, c, 1_000);
    expect(applyAction(w, c.id, { type: "sell_fd", fd: 1_000 })).toEqual({ ok: true });
    expect(w.ledger.balance(HAUL_POT)).toBe(0);
    const t = van(w, c);
    noteDelivery(w, c, t, load(w, 1_000), false);
    noteDelivery(w, c, t, load(w, 250), false);
    for (let d = 1; d <= 40 && c.withdrawals.length > 0; d++) {
      w.t += DAY;
      dailyBridge(w); // the bridge's daily clearing alone
    }
    expect(c.withdrawals).toEqual([]);
    expect(allowanceFd(w, c)).toBe(0);
    expect(w.allowance!.totals.usedFd).toBeCloseTo(250, 9);
    expect(w.ledger.balance(HAUL_POT)).toBeGreaterThan(0);
  });
});

describe("a sale's quote and the day the sale clears", () => {
  const FEE_DAYS = 14;
  const FD = 100;
  /** The exchange's launch fee on, 50% at first, and the bridge's wait: `start` days at the launch, `end` once `over` days have passed. */
  const held = (base: EconomyConfig, [start, end, over]: readonly [number, number, number], more: Record<string, number | boolean> = {}): EconomyConfig =>
    applyLevers(base, {
      "token.exchange.launchFee.enabled": true,
      "token.exchange.launchFee.startPct": 0.5,
      "token.exchange.launchFee.days": FEE_DAYS,
      "token.bridge.enabled": true,
      "token.bridge.delayDays.start": start,
      "token.bridge.delayDays.end": end,
      "token.bridge.delayDays.overDays": over,
      ...more,
    });
  /** A launched world and a company with FD to sell, `cleared` FD of it inside its allowance, at ten in the morning `since` days after the launch. */
  function seller(cfg: EconomyConfig, since: number, cleared = 0): { w: World; c: Company } {
    const w = launched(cfg);
    const c = company(w, "Quince");
    fund(w, c, 10_000);
    if (cleared > 0) {
      const t = van(w, c);
      noteDelivery(w, c, t, load(w, 1_000), false); // ramps the odometer to rampMiles
      noteDelivery(w, c, t, load(w, cleared), false);
      expect(allowanceFd(w, c)).toBeCloseTo(cleared, 9);
    }
    w.t += since * DAY + 600;
    return { w, c };
  }
  /** Sells FD, then lets the bridge's midnights pass, nothing else moving: what was burned, what the pot took, and the day it cleared. */
  function sells(w: World, c: Company): { burned: number; pot: number; day: number } {
    const [burned0, pot0] = [burnedFee(w), w.ledger.balance(HAUL_POT)];
    expect(applyAction(w, c.id, { type: "sell_fd", fd: FD })).toEqual({ ok: true });
    for (let d = Math.floor(w.t / DAY) + 1; c.withdrawals.length > 0; d++) {
      w.t = d * DAY;
      dailyBridge(w);
      expect(d).toBeLessThan(200);
    }
    return { burned: burnedFee(w) - burned0, pot: w.ledger.balance(HAUL_POT) - pot0, day: Math.floor(w.t / DAY) };
  }
  const cents = (x: number) => Math.round(x * 100) / 100;

  // A wait longer than the launch fee's days, one that ends inside them, and none (the next midnight).
  for (const wait of [[28, 8, 730], [4, 2, 10], [0, 0, 1]] as const)
    it(`a wait of ${wait[0]} days at the launch: the normal rate quoted is the one the sale pays when it clears, asked inside the launch fee's days or after`, () => {
      const cfg = held(ON, wait);
      const base = cfg.token.exchange.sellFeePct;
      for (const since of [0, 1, 5, 9, 13, 20]) {
        const { w, c } = seller(cfg, since, 2_000);
        const plain = normalRate(w, FD); // the size's part alone, the launch fee left out
        const today = launchFeeRate(w, base);
        expect(today > 0).toBe(since < FEE_DAYS);
        const q = quoteSale(w, c, FD);
        const day = saleRatesDay(w, c);
        const quotedAt = launchFeeRate(w, base, day);
        const paid = sells(w, c);
        expect(paid.day).toBe(day);
        expect(launchFeeRate(w, base)).toBe(quotedAt);
        expect(q.normalRate).toBeCloseTo(Math.max(launchFeeRate(w, base), plain), 12);
        expect(paid.burned).toBeCloseTo(cents(FD * q.normalRate), 2);
        expect([q.insideFd, q.rate, cents(paid.pot)]).toEqual([FD, q.normalRate, 0]);
        // The day the sale clears, not the day it's asked for: past the launch fee's days none of it is left.
        if (day - w.token.launchDay! >= FEE_DAYS) expect(q.normalRate).toBeCloseTo(plain, 12);
        else expect(q.normalRate).toBeGreaterThan(plain);
        if (since < FEE_DAYS) expect(q.normalRate).toBeLessThan(today);
      }
    });

  it("beyond the allowance too: the rate in all and its two parts are what the sale pays", () => {
    for (const cleared of [0, 40]) {
      const { w, c } = seller(held(ON, [4, 2, 10]), 3, cleared);
      const q = quoteSale(w, c, FD);
      expect([q.insideFd, q.penaltyRate, q.rate]).toEqual([cleared, K.penaltyPct, quoteSaleFee(w, c, FD)]);
      expect(q.rate).toBeCloseTo((cleared * q.normalRate + (FD - cleared) * K.penaltyPct) / FD, 12);
      const paid = sells(w, c);
      expect(paid.burned).toBeCloseTo(cents(FD * q.normalRate), 2);
      expect(paid.burned + paid.pot).toBeCloseTo(cents(FD * q.rate), 2);
    }
  });

  it("with the allowance off, the early-sale tax quoted is the clearing day's as well, bought FD exempt from it", () => {
    const TAX_DAYS = 30;
    const taxed = held(BASE, [8, 8, 1], { "token.exchange.launchTax.enabled": true, "token.exchange.launchTax.days": TAX_DAYS, "token.exchange.launchTax.boughtExempt": true });
    for (const since of [0, 3, 10, 21, 25])
      for (const bought of [0, 40]) {
        const { w, c } = seller(taxed, since);
        c.boughtFdOpen = bought;
        const plain = normalRate(w, FD);
        const today = launchTaxRate(w);
        const q = quoteSale(w, c, FD);
        const paid = sells(w, c);
        expect(paid.day - w.token.launchDay!).toBe(since + 8);
        const normal = Math.max(launchFeeRate(w, taxed.token.exchange.sellFeePct), plain);
        expect(q.normalRate).toBeCloseTo(normal, 12);
        expect(q.penaltyRate).toBeCloseTo(Math.max(launchTaxRate(w), normal), 12);
        expect(q.penaltyRate).toBeLessThan(today);
        expect(paid.burned).toBeCloseTo(cents(FD * q.rate), 2);
        expect(q.insideFd).toBe(q.penaltyRate > q.normalRate ? bought : FD);
      }
    // Asked while the tax still stands and cleared after its last day: none of it.
    const { w, c } = seller(taxed, 25);
    expect(launchTaxRate(w)).toBeGreaterThan(taxed.token.exchange.sellFeePct);
    expect(quoteSaleFee(w, c, FD)).toBeCloseTo(normalRate(w, FD), 12);
  });

  it("with the bridge off, or from a wallet outside the game, a sale settles at once and the quote reads today's rates", () => {
    const off = { "token.bridge.enabled": false };
    const base = ON.token.exchange.sellFeePct;
    for (const since of [0, 5, 13, 20]) {
      const { w, c } = seller(held(ON, [28, 8, 730], off), since, 2_000);
      expect(saleRatesDay(w, c)).toBe(Math.floor(w.t / DAY));
      const q = quoteSale(w, c, FD);
      expect(q.normalRate).toBe(Math.max(launchFeeRate(w, base), normalRate(w, FD)));
      expect(sells(w, c).burned).toBeCloseTo(cents(FD * q.normalRate), 2);

      const taxed = seller(held(BASE, [28, 8, 730], { ...off, "token.exchange.launchTax.enabled": true }), since);
      const t = quoteSale(taxed.w, taxed.c, FD);
      expect([t.rate, t.penaltyRate]).toEqual([launchTaxRate(taxed.w), launchTaxRate(taxed.w)]);
      expect(sells(taxed.w, taxed.c).burned).toBeCloseTo(cents(FD * t.rate), 2);

      const out = seller(held(ON, [28, 8, 730]), since);
      out.c.onChain = true;
      const r = quoteSale(out.w, out.c, FD);
      expect([r.rate, r.normalRate, r.insideFd]).toEqual([Math.max(launchFeeRate(out.w, base), base), r.rate, FD]);
      expect(sells(out.w, out.c)).toMatchObject({ burned: expect.closeTo(cents(FD * r.rate), 2), day: Math.floor(out.w.t / DAY) });
    }
  });

  it("a quote changes nothing in the world", () => {
    const { w, c } = seller(held(ON, [28, 8, 730]), 3, 300);
    const before = encodeWorld(w);
    quoteSale(w, c, FD);
    quoteSaleFee(w, c, FD);
    expect(encodeWorld(w)).toBe(before);
  });
});

describe("the haul pot", () => {
  it("pays people's carriers each loaded mile at the last period's rate, never more than it holds; bots are not paid", () => {
    const w = launched(ON);
    const c = company(w, "Nyssa");
    const bot = company(w, "Oak", false);
    const t = van(w, c);
    const u = van(w, bot);
    const cash = (x: Company) => w.ledger.balance(companyAccount(x.id));
    const [c0, bot0] = [cash(c), cash(bot)];
    w.ledger.post(w.t, "faucet:starting_grant", HAUL_POT, 700, "test");
    const day0 = Math.floor(w.t / DAY);
    dailyAllowance(w, day0); // the first period starts
    expect(haulPot(w)).toEqual({ fd: 700, ratePerMile: 0, periodStart: day0 });
    noteDelivery(w, c, t, load(w, 1_000), false); // paid nothing: no rate yet
    noteDelivery(w, bot, u, load(w, 5_000), false); // a bot's miles don't count toward the period
    expect(cash(c)).toBe(c0);
    for (let d = 1; d < K.payEveryDays; d++) dailyAllowance(w, day0 + d);
    expect(haulPot(w).ratePerMile).toBeCloseTo(700 / 1_000, 12);
    expect(haulPot(w).periodStart).toBe(day0 + K.payEveryDays);
    noteDelivery(w, c, t, load(w, 333), false);
    expect(cash(c) - c0).toBeCloseTo(Math.floor(333 * 0.7 * 100) / 100, 2);
    noteDelivery(w, bot, u, load(w, 333), false);
    expect(cash(bot)).toBe(bot0);
    noteDelivery(w, c, t, load(w, 1_000), false); // more than the pot holds: what it holds
    expect(w.ledger.balance(HAUL_POT)).toBe(0);
    expect(cash(c) - c0).toBeCloseTo(700, 2);
    expect(w.allowance!.totals.paidFd).toBeCloseTo(700, 2);
    w.ledger.assertBalanced();
  });

  it("a period with no people's miles sets the rate to 0", () => {
    const w = launched(ON);
    w.ledger.post(w.t, "faucet:starting_grant", HAUL_POT, 100, "test");
    for (let d = 0; d < K.payEveryDays; d++) dailyAllowance(w, d);
    expect(haulPot(w).ratePerMile).toBe(0);
  });

  it("the state travels in the world's checkpoint", () => {
    const w = launched(ON);
    const c = company(w, "Pine");
    const t = van(w, c);
    noteDelivery(w, c, t, load(w, 1_000), false);
    noteDelivery(w, c, t, load(w, 500), false);
    dailyAllowance(w, 3);
    const back = decodeWorld(encodeWorld(w), { cfg: ON, net: w.net, feeds: w.feeds }).w;
    expect(back.allowance).toEqual(w.allowance);
    expect(allowanceFd(back, back.companies.find((x) => x.id === c.id)!)).toBeCloseTo(500, 9);
  });
});

describe("the team's share to the reserve", () => {
  const circ = applyLevers(BASE, { "token.circular.enabled": true, "token.circular.shares.dev": 0.15, "token.treasury.vest.cliffWeeks": 0, "token.treasury.vest.priceFloor": false });
  const to = applyLevers(circ, { "token.circular.teamToReserve": true });

  it("on: the reserve holds the team's share at genesis, there is no team allocation, and the rates' factor reads the new genesis", () => {
    expect(genesisShares(circ.token.circular)).toEqual({ reserve: 0.6, pool: 0.025, airdrop: 0.023, dev: 0.15 });
    expect(genesisShares(to.token.circular)).toEqual({ reserve: 0.75, pool: 0.025, airdrop: 0.023, dev: 0 });
    const a = world(circ);
    const b = world(to);
    const cap = circ.token.circular.capFd;
    expect(a.ledger.reserve()).toBeCloseTo(cap * 0.6, 2);
    expect(a.ledger.balance("alloc:dev")).toBeCloseTo(cap * 0.15, 2);
    expect(b.ledger.reserve()).toBeCloseTo(cap * 0.75, 2);
    expect(b.ledger.balance("alloc:dev")).toBe(0);
    expect(b.ledger.balance("alloc:treasury")).toBeCloseTo(a.ledger.balance("alloc:treasury"), 2);
    expect(reserveFactor(b)).toBeCloseTo(1, 9); // the reserve at its genesis
    b.ledger.assertBalanced();
  });

  it("on: nothing vests, from the team's allocation or the treasury's", () => {
    for (const [cfg, sells] of [[circ, true], [to, false]] as const) {
      const w = launched(cfg);
      const treasury = w.ledger.balance("alloc:treasury");
      for (let i = 0; i < 7; i++) w.token.priceHistory.push(w.token.launchPriceUsd);
      w.t += 7 * DAY;
      weeklyVest(w);
      expect(w.token.treasury.vestedFd > 0).toBe(sells);
      if (!sells) {
        expect(w.ledger.balance("alloc:treasury")).toBe(treasury);
        expect(w.token.treasury.vestBaseFd).toBe(0);
      }
    }
  });
});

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
  launchToken,
  noteDelivery,
  quoteSale,
  quoteSaleFee,
  reserveFactor,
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

import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import {
  applyAction,
  companyAccount,
  createWorld,
  dailyFees,
  decodeWorld,
  encodeWorld,
  feeDueUsd,
  feeFdFor,
  FEES_HELD,
  formCompany,
  launchToken,
  proActive,
  proPriceUsd,
  proStatus,
  proTrialUsed,
  type Company,
  type World,
} from "@lanes/engine";
import { liveBefore20261226 } from "./live-before-2026-12-26.js";

/** Pro (token.pro; pro.ts): the trial once per account, paid with the weekly fee, the lapse, and the test world's switch. */
const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);
const ON = applyLevers(LIVE, { "token.fees.enabled": true, "token.pro.enabled": true });
const DAY = LIVE.time.gameMinutesPerDay;

const world = (cfg: EconomyConfig, test?: boolean): World => createWorld({ cfg, net, feeds: neutralFeeds, seed: 3, test });
const cash = (w: World, c: Company) => w.ledger.balance(companyAccount(c.id));
const person = (w: World, key: string, name = `Co ${key}`): Company =>
  formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: `player:${key}`, orders: [], freePath: true, human: true });
const pay = (w: World, c: Company, extra: Partial<{ file: boolean; prepayWeeks: number }> = {}, inn: "fd" | "usd" = "fd") => applyAction(w, c.id, { type: "pay_fee", in: inn, pro: true, ...extra });
function endDay(w: World, day: number): void {
  w.t = (day + 1) * DAY - 1;
  dailyFees(w, day);
}
const endDays = (w: World, from: number, to: number) => {
  for (let d = from; d <= to; d++) endDay(w, d);
};

describe("the switch", () => {
  it("is off in the base config and the live levers", () => {
    for (const cfg of [economyConfig, LIVE]) expect(cfg.token.pro).toEqual({ enabled: false, weekUsd: 5 });
  });

  it("off: no trial, no field on a company or the world, a test world isn't marked, and both orders are refused", () => {
    const w = world(LIVE, true);
    const c = person(w, "a");
    expect([w.test, w.proTrials, c.pro, proStatus(w, c), proActive(w, c)]).toEqual([undefined, undefined, undefined, null, false]);
    expect(pay(w, c)).toEqual({ ok: false, reason: "Pro isn't available" });
    expect(applyAction(w, c.id, { type: "set_pro", on: true })).toEqual({ ok: false, reason: "Pro isn't available" });
    expect(Object.keys(JSON.parse(encodeWorld(w)).world)).not.toContain("proTrials");
  });
});

describe("the trial", () => {
  it("runs to the end of the first fee week, once per account; a company that isn't a person's has none", () => {
    const w = world(ON);
    w.t = 3 * DAY + 100;
    const a = person(w, "a");
    expect(proStatus(w, a)).toEqual({ active: true, kind: "trial", paidThrough: 31 * DAY, endsDay: 31 });
    w.t = 31 * DAY - 1;
    expect(proActive(w, a)).toBe(true);
    w.t = 31 * DAY;
    expect(proActive(w, a)).toBe(false); // lapsed at the end of its last week
    expect(proStatus(w, a)).toMatchObject({ active: false, kind: "trial" });
    const again = person(w, "a", "Again");
    const b = person(w, "b");
    const bot = formCompany(w, { name: "Bot", role: "carrier", homeHubId: "DAL", strategy: "steady", orders: [], freePath: true });
    expect([again.pro, b.pro?.kind, bot.pro]).toEqual([undefined, "trial", undefined]);
    expect(w.proTrials).toEqual(["player:a", "player:b"]);
    expect([proTrialUsed(w, "player:a"), proTrialUsed(w, "player:c")]).toEqual([true, false]);
  });

  it("a person's brokerage goes by its carrier's Pro", () => {
    const w = world(ON);
    const c = person(w, "a");
    const b = formCompany(w, { name: "A Logistics", role: "broker", homeHubId: "DAL", strategy: `brokerage:${c.strategy}`, orders: [], freePath: false, human: true, grant: false });
    b.partnerId = c.id;
    c.partnerId = b.id;
    expect(b.pro).toBeUndefined();
    expect(proStatus(w, b)).toEqual(proStatus(w, c));
    expect(pay(w, b)).toEqual({ ok: false, reason: "only a player's carrier can pay for Pro" });
  });
});

describe("paying", () => {
  it("with nothing due: a week at $5 in FD, all held by the studio, none burned, following on from the trial", () => {
    const w = world(ON);
    const c = person(w, "a");
    endDays(w, 0, 4);
    const fd = feeFdFor(w, 5);
    const [before, burned] = [cash(w, c), w.ledger.balance("sink:buyback")];
    expect(pay(w, c)).toEqual({ ok: true });
    expect(before - cash(w, c)).toBeCloseTo(fd, 6);
    expect(w.ledger.balance(FEES_HELD)).toBeCloseTo(fd, 6);
    expect(w.ledger.balance("sink:buyback")).toBe(burned);
    expect(proStatus(w, c)).toEqual({ active: true, kind: "paid", paidThrough: 56 * DAY, endsDay: 56 });
    w.ledger.assertBalanced();
  });

  it("with the week's fee due: both in one order, in FD only; refused whole when the FD covers only one, whatever the wallet holds", () => {
    const w = world(applyLevers(ON, { "token.fees.dueFromCash": false })); // the bill left due with cash in hand
    const c = person(w, "a");
    endDays(w, 0, 27);
    expect(feeDueUsd(w, c)).toBe(5);
    const fd = feeFdFor(w, 5);
    w.ledger.post(w.t, companyAccount(c.id), "test:spent", cash(w, c) - 1.5 * fd, "test");
    c.usd.wallet = 1_000;
    expect(pay(w, c)).toEqual({ ok: false, reason: "not enough FD" });
    expect([feeDueUsd(w, c), cash(w, c), proStatus(w, c)!.kind, c.usd.wallet]).toEqual([5, 1.5 * fd, "trial", 1_000]);
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), fd, "test");
    const burned = w.ledger.balance("sink:buyback");
    expect(pay(w, c)).toEqual({ ok: true });
    expect(feeDueUsd(w, c)).toBe(0);
    expect(w.ledger.balance("sink:buyback") - burned).toBeCloseTo(Math.round(fd * 50) / 100, 6); // the fee's half
    expect(w.ledger.balance(FEES_HELD)).toBeCloseTo(fd - Math.round(fd * 50) / 100 + fd, 6); // the fee's other half, and Pro whole
    expect(proStatus(w, c)).toMatchObject({ active: true, kind: "paid", paidThrough: 56 * DAY }); // the week the midnight began
  });

  it("weeks ahead at 5% off with the fee's weeks; never past 12 weeks; in FD only", () => {
    const w = world(ON);
    const c = person(w, "a");
    endDays(w, 0, 1);
    expect([proPriceUsd(w), proPriceUsd(w, 3), proPriceUsd(w, 4)]).toEqual([5, 15, 19]); // the fee's threshold, four weeks
    const one = world(applyLevers(ON, { "token.fees.prepay.discountFromWeeks": 1 }));
    expect([proPriceUsd(one), proPriceUsd(one, 3)]).toEqual([5, 14.25]); // a week as it falls due has no discount
    const before = cash(w, c);
    expect(pay(w, c, { prepayWeeks: 4 })).toEqual({ ok: true });
    expect(before - cash(w, c)).toBeCloseTo(2 * feeFdFor(w, 19), 6); // the fee's four weeks and Pro's
    expect(proStatus(w, c)!.paidThrough).toBe((28 + 4 * 28) * DAY); // after the trial's week
    expect(pay(w, c, { prepayWeeks: 9 })).toEqual({ ok: false, reason: "pay at most 12 weeks ahead" });
    expect(pay(w, c, {}, "usd")).toEqual({ ok: false, reason: "Pro is paid in FD" });
    // A lapse (the fee kept paid): paying again starts from today's week, the one ending at day 224.
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 10_000, "test");
    for (let d = 2; d <= 199; d++) {
      endDay(w, d);
      if (feeDueUsd(w, c) > 0) expect(applyAction(w, c.id, { type: "pay_fee", in: "fd" })).toEqual({ ok: true });
    }
    expect(proActive(w, c)).toBe(false);
    expect(pay(w, c)).toEqual({ ok: true });
    expect(proStatus(w, c)!.paidThrough).toBe(224 * DAY);
  });
});

describe("the token's launch", () => {
  it("weeks of Pro paid past the one running end at it with the fees on (launchEndsBetaPaid); with the fees off they stay", () => {
    for (const fees of [true, false]) {
      const w = world(applyLevers(ON, { "token.fees.enabled": fees }));
      const c = person(w, "a");
      w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 100_000, "test");
      expect(w.cfg.token.fees.launchEndsBetaPaid).toBe(true);
      expect(pay(w, c, { prepayWeeks: 8 })).toEqual({ ok: true });
      const to = c.pro!.paidThrough;
      expect(to).toBeGreaterThan(200 * DAY);
      w.t = 10 * DAY + 60;
      launchToken(w);
      expect(proStatus(w, c)).toMatchObject({ active: true, kind: "paid", paidThrough: fees ? 28 * DAY : to });
    }
  });
});

describe("the test world's switch", () => {
  it("refused in a world not made as a test world; in a test world, on with no end and off at once", () => {
    const shared = world(ON);
    const s = person(shared, "a");
    expect(applyAction(shared, s.id, { type: "set_pro", on: true })).toEqual({ ok: false, reason: "Pro can be switched by hand only in a test world" });
    const w = world(ON, true);
    expect(w.test).toBe(true);
    const c = person(w, "test");
    expect(applyAction(w, c.id, { type: "set_pro", on: true })).toEqual({ ok: true });
    w.t = 5_000 * DAY;
    expect(proStatus(w, c)).toMatchObject({ active: true, kind: "test", paidThrough: Number.MAX_SAFE_INTEGER });
    expect(applyAction(w, c.id, { type: "set_pro", on: false })).toEqual({ ok: true });
    expect(proStatus(w, c)).toMatchObject({ active: false, kind: "test", paidThrough: w.t });
    expect(applyAction(w, c.id, { type: "set_pro", on: "yes" as unknown as boolean })).toEqual({ ok: false, reason: "bad switch" });
  });
});

describe("the state", () => {
  it("travels in the world's checkpoint", () => {
    const w = world(ON, true);
    const c = person(w, "a");
    endDays(w, 0, 3);
    expect(pay(w, c)).toEqual({ ok: true });
    const back = decodeWorld(encodeWorld(w), { cfg: ON, net: w.net, feeds: w.feeds }).w;
    expect([back.test, back.proTrials, back.companies[0]!.pro]).toEqual([true, ["player:a"], c.pro]);
  });

  it("switched on over a world that has run: no company is Pro until it pays; companies formed from then on have a trial", () => {
    const w = world(liveBefore20261226()); // no fee week ran before the switch
    const old = person(w, "a");
    w.t = 40 * DAY;
    const on = decodeWorld(encodeWorld(w), { cfg: ON, net: w.net, feeds: w.feeds }).w;
    expect(proStatus(on, on.companies[old.id - 1]!)).toBeNull();
    const fresh = person(on, "b");
    expect(proStatus(on, fresh)).toEqual({ active: true, kind: "trial", paidThrough: 68 * DAY, endsDay: 68 });
    endDay(on, 40);
    on.ledger.post(on.t, "faucet:starting_grant", companyAccount(old.id), 1_000, "test");
    expect(pay(on, on.companies[old.id - 1]!)).toEqual({ ok: true });
    expect(proStatus(on, on.companies[old.id - 1]!)).toMatchObject({ active: true, kind: "paid", paidThrough: 68 * DAY });
  });
});

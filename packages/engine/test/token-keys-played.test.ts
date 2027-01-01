import { describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { botState, populate, restoreBotState, ruleBotHook, type BotState } from "@lanes/agents";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import {
  applyAction, buildReport, CIRCULAR_BURNS, createWorld, dayOf, decodeWorld, encodeWorld, EXCHANGE_ACCOUNT, fdPriceUsd, feeDueUsd, feeFree, feePriceUsd, formCompany, sellableFd, stepHour, valuation, type Company, type World,
} from "../src/index.js";
import { burnsOf, evaluateGate } from "../../../apps/sim/src/gate.js";
import { BURNS, EMPTY_SIDE, expectCapWhole, FLOOR_PRICE, fund, LIVE, without } from "./token-keys-world.js";

/**
 * Worlds of stand-ins and three people's companies on the live levers, played from before a launch with no bids and no
 * dollars to 60 game days after it, with each of the three keys on alone and with all three.
 */
const LAUNCH = 6;
const DAYS = LAUNCH + 60;
const FLOOR = 0.004;
const START = applyLevers(LIVE, {
  "unlockLadder.enabled": false,
  "unlockLadder.beta.enabled": false,
  "token.betaYears": LAUNCH / LIVE.time.daysPerSeason,
  "token.bridge.delayDays.start": 3,
  "token.bridge.delayDays.end": 2,
  "token.bridge.delayDays.overDays": 20,
  "token.fees.payIn": "either",
});
const KEYS: readonly (readonly [string, Record<string, unknown>])[] = [
  ["a pool with an empty side", { [EMPTY_SIDE]: true }],
  ["the least price a fee counts at", { [FLOOR_PRICE]: FLOOR }],
  ["burned FD to the reserve", { [BURNS]: "all" }],
  ["burned FD to the reserve but a buyback's", { [BURNS]: "allButBuyback" }],
  ["all three", { [EMPTY_SIDE]: true, [FLOOR_PRICE]: FLOOR, [BURNS]: "all" }],
];
const at = buildNetwork(hubs, START);
const text = (w: World): string => encodeWorld(w, botState(w));
const named = (w: World, name: string): Company => w.companies.find((c) => c.name === name)!;
const ok = { ok: true };

function start(cfg: EconomyConfig): World {
  const w = createWorld({ cfg, net: at, feeds: neutralFeeds, seed: 21 });
  populate(w, { freeOwnerOperators: 25, fleets: 0, brokers: 0, standIns: true } as never);
  for (const name of ["Alder", "Birch", "Cedar"]) {
    const c = formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
    fund(w, c, 600_000);
    c.usd.wallet = 3_000;
  }
  return w;
}

/**
 * What the three people do at the start of a day, from the world alone, so a restored one does the same: Alder pays its
 * fees in dollars, the others in FD. Returns how many sales were refused because the pool held no dollars.
 */
function orders(w: World): number {
  const day = dayOf(w.t, w.cfg);
  const people = ["Alder", "Birch", "Cedar"].map((n) => named(w, n)) as [Company, Company, Company];
  const [alder, birch, cedar] = people;
  const does = (c: Company, a: Parameters<typeof applyAction>[2]) => applyAction(w, c.id, a);
  if (day === 2) {
    expect(does(birch, { type: "buy_item", item: "yardSmall", pay: "fd" })).toEqual(ok);
    expect(does(birch, { type: "stake_fd", fd: 50_000 })).toEqual(ok);
    expect(does(birch, { type: "unstake_fd", fd: 10_000, instant: true })).toEqual(ok);
  }
  let refused = 0;
  if (day > LAUNCH) {
    if (day === LAUNCH + 1) for (const c of people) fund(w, c, 50_000);
    for (const c of people) if (feeFree(w, c)) does(c, { type: "pay_fee", in: c === alder ? "usd" : "fd", file: true });
    if (feeDueUsd(w, alder) > 0) expect(does(alder, { type: "pay_fee", in: "usd" })).toEqual(ok);
    // The first dollars reach the pool ten days after the launch, then a few each week.
    if (day === LAUNCH + 10) expect(does(alder, { type: "buy_fd", usd: 400 })).toEqual(ok);
    if (day > LAUNCH + 10 && day % 7 === 0) expect(does(alder, { type: "buy_fd", usd: 60 })).toEqual(ok);
    if (day % 4 === 0)
      for (const c of [birch, cedar]) {
        const fd = Math.floor(sellableFd(w, c) / 4);
        if (fd < 100) continue;
        const sale = does(c, { type: "sell_fd", fd });
        if (!sale.ok && sale.reason.startsWith("FD can't be sold yet")) refused++;
      }
    if (day % 20 === 0 && cedar.withdrawals.length > 0) does(cedar, { type: "cancel_withdrawal" });
  }
  return refused;
}

/** A day of the world; the sales refused in it. */
function day(w: World): number {
  const refused = orders(w);
  for (let h = 0; h < 24; h++) stepHour(w, ruleBotHook);
  return refused;
}

/** The FD posted to the burning sinks so far, and of it what the buyback bought, counted as it is posted. */
function countBurns(w: World): { all: number; bought: number } {
  const seen = { all: 0, bought: 0 };
  const post = w.ledger.post.bind(w.ledger);
  w.ledger.post = (...x) => {
    const [, , to, fd, ref] = x;
    if (CIRCULAR_BURNS.has(to)) {
      seen.all += Math.round(fd * 100);
      if (ref.startsWith("buyback:")) seen.bought += Math.round(fd * 100);
    }
    return post(...x);
  };
  const unburn = w.ledger.unburn.bind(w.ledger);
  w.ledger.unburn = (...x) => {
    const back = unburn(...x);
    seen.all -= Math.round(back * 100);
    return back;
  };
  return seen;
}

describe("played through a launch with no bids and no dollars", () => {
  for (const [name, levers] of KEYS) {
    it(`${name}: ${DAYS} days, the ledger at zero and the cap whole each day`, () => {
      const cfg = applyLevers(START, levers);
      const K = cfg.token;
      const w = start(cfg);
      const seen = countBurns(w);
      let [refused, requests] = [0, 0];
      let least = Infinity;
      for (let d = 0; d < DAYS; d++) {
        const before = w.token.poolUsd;
        const no = day(w);
        refused += no;
        requests += w.companies.reduce((s, c) => s + c.withdrawals.length, 0);
        expectCapWhole(w);
        // What was destroyed: every burn, none of them, or the buyback's alone.
        const gone = K.circular.burnsToReserve === "none" ? seen.all : K.circular.burnsToReserve === "all" ? 0 : seen.bought;
        expect(Math.round(w.ledger.burned() * 100)).toBe(gone);
        expect(Math.round(valuation(w).totalSupplyFd * 100)).toBe(Math.round(w.ledger.minted() * 100) - gone);
        if (w.token.launchDay === null) continue;
        if (K.exchange.emptySide!.enabled && before < 0.01 && d < LAUNCH + 10) expect(w.companies.every((c) => c.withdrawals.length === 0)).toBe(true);
        if (K.fees.floorPriceUsd! > 0) {
          expect(feePriceUsd(w)).toBe(Math.max(FLOOR, fdPriceUsd(w) || feePriceUsd(w)));
          least = Math.min(least, fdPriceUsd(w));
        }
      }
      expect(w.token.launchDay).toBe(LAUNCH);
      expect(w.token.floorUsd).toBe(K.launch.priceUsd);
      expect(w.token.poolUsd).toBeGreaterThan(300);
      expect(w.token.treasury.buybackUsd).toBeGreaterThan(0);
      expect(w.token.treasury.buybackFd).toBeGreaterThan(0);
      expect(requests).toBeGreaterThan(0);
      if (K.exchange.emptySide!.enabled) {
        // Sales asked for before the pool had dollars were refused; later ones cleared, and the pool still has most of its FD.
        expect(refused).toBeGreaterThan(0);
        expect(w.token.exchange.soldFd).toBeGreaterThan(0);
        expect(w.ledger.balance(EXCHANGE_ACCOUNT)).toBeGreaterThan(K.launch.liquidityFd / 2);
      }
      if (K.fees.floorPriceUsd! > 0) expect(least).toBeLessThan(FLOOR);
      expect(seen.all).toBeGreaterThan(seen.bought);
      // The sim's gate reads the same from the days alone (apps/sim/src/gate.ts): what was destroyed, what went to the reserve,
      // and the reserve's net draw, which is faucets less operating sinks less what went to it.
      const destroyed = K.circular.burnsToReserve === "none" ? seen.all : K.circular.burnsToReserve === "all" ? 0 : seen.bought;
      const back = (seen.all - destroyed) / 100;
      expect(burnsOf(w.metrics.days)).toEqual({ destroyedFd: destroyed / 100, toReserveFd: back });
      const run = { report: buildReport(w), days: w.metrics.days };
      const { netEmittedFd, overshootFd, plannedFd, burnsToReserveFd } = evaluateGate(run, run).reported;
      const faucetsLessSinks = w.metrics.days.reduce((a, d) => a + (d.faucetFd - d.sinkFd), 0);
      expect([netEmittedFd, overshootFd, burnsToReserveFd]).toEqual([faucetsLessSinks - back, faucetsLessSinks - back - plannedFd, back > 0 ? back : undefined]);
    }, 600_000);
  }

  it("all three: one seed played twice is equal, and a world saved after the launch and restored plays on the same", () => {
    const cfg = applyLevers(START, KEYS.at(-1)![1]);
    const [a, b] = [start(cfg), start(cfg)];
    let back: World | null = null;
    for (let d = 0; d < LAUNCH + 24; d++) {
      for (const w of [a, b, ...(back ? [back] : [])]) day(w);
      const now = text(a);
      expect(text(b) === now).toBe(true);
      if (back) expect(text(back) === now).toBe(true);
      if (d === LAUNCH + 12) {
        const { w: r, extras } = decodeWorld(now, { cfg, net: at, feeds: a.feeds });
        restoreBotState(r, extras as BotState);
        back = r;
      }
    }
    expect(back).not.toBeNull();
  }, 600_000);

  it("the defaults: the days are those of a config without the keys", () => {
    const [a, b] = [start(START), start(without(START))];
    for (let d = 0; d < LAUNCH + 20; d++) {
      day(a);
      day(b);
    }
    expect(text(b) === text(a)).toBe(true);
  }, 600_000);
});

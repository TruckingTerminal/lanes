import { expect } from "vitest";
import { applyLevers, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import { applyAction, companyAccount, createWorld, formCompany, launchToken, type Company, type World } from "../src/index.js";
import { NEITHER_WAY } from "./freight-ways.js";

/**
 * The set-up for the tests of three token keys, each at the rule as it was by default: a pool with one empty side
 * (token.exchange.emptySide), the least price a fee in FD is counted at (token.fees.floorPriceUsd) and where burned FD goes
 * (token.circular.burnsToReserve). The live levers, and two launches: with a bid at the opening auction and with none.
 */
export const LIVE = withLiveLevers();
export const net = buildNetwork(hubs, LIVE);
export const DAY = LIVE.time.gameMinutesPerDay;

export const EMPTY_SIDE = "token.exchange.emptySide.enabled";
export const FLOOR_PRICE = "token.fees.floorPriceUsd";
export const BURNS = "token.circular.burnsToReserve";

/** The live levers with the sale's other charges and the fees off, and a small tranche: launchWithBid opens a pool of 150,000 FD. */
export const BASE = applyLevers(LIVE, {
  ...NEITHER_WAY,
  "token.fees.enabled": false,
  "token.exchange.allowance.enabled": false,
  "token.exchange.launchTax.enabled": false,
  "token.exchange.launchFee.enabled": false,
  "token.launch.auction.trancheFd": 150_000,
});
/** BASE with the fees on, a bill paid by the order only. */
export const FEES = applyLevers(BASE, { "token.fees.enabled": true, "token.fees.dueFromCash": false });

/** A config as one written before these keys: none of the three in it. */
export function without(cfg: EconomyConfig): EconomyConfig {
  const out = structuredClone(cfg);
  const { exchange, fees, circular } = out.token;
  for (const [node, key] of [[exchange, "emptySide"], [fees, "floorPriceUsd"], [circular, "burnsToReserve"]] as [Record<string, unknown>, string][]) {
    expect(key in node).toBe(true);
    delete node[key];
  }
  return out;
}

export const world = (cfg: EconomyConfig, seed = 11): World => createWorld({ cfg, net, feeds: neutralFeeds, seed, keepLedgerEntries: true });
export const fund = (w: World, c: Company, fd: number) => w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), fd, "test");
export const cash = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));

/** A carrier with no FD: what its first permits cost it is funded. */
export function company(w: World, name: string, human = false): Company {
  const c = formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human, grant: false });
  if (cash(w, c) < 0) fund(w, c, -cash(w, c));
  return c;
}
/** A company with cash and miles before the launch, so the launch has an airdrop to share. */
function early(w: World): Company {
  const c = company(w, "Seed");
  fund(w, c, 200_000);
  c.milesTotal = 1_000;
  return c;
}
/** Launches the token now with no bid and no dollars: the pool opens with FD alone, the reference price its floor. */
export function launchBare(w: World): Company {
  const c = early(w);
  launchToken(w);
  expect([w.token.poolUsd, w.token.floorUsd]).toEqual([0, w.cfg.token.launch.priceUsd]);
  return c;
}
/** Launches the token now: one company's bid opens the pool with dollars, and there is no floor. */
export function launchWithBid(w: World): Company {
  const c = early(w);
  c.usd.wallet = 1_000;
  expect(applyAction(w, c.id, { type: "bid_auction", usd: 1_000 })).toEqual({ ok: true });
  launchToken(w);
  expect(w.token.poolUsd).toBeGreaterThan(0);
  expect(w.token.floorUsd).toBe(0);
  return c;
}

/** In circular mode the cap is where it was minted to: companies, the reserve, the allocations, what the game holds and what burned, to the cent. */
export function expectCapWhole(w: World): void {
  const l = w.ledger;
  l.assertBalanced();
  expect(Math.round((l.supply() + l.reserve() + l.allocated() + l.held() + l.burned()) * 100)).toBe(Math.round(l.minted() * 100));
}

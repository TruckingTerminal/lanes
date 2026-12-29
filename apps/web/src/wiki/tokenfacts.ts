import type { EconomyConfig } from "@lanes/config";
import {
  bridgeDelayDays,
  EXCHANGE_ACCOUNT,
  genesisShares,
  launchFeeRate,
  logbookCatalogue,
  quoteSale,
  reputationFactor,
  sellLimitShare,
  workingCapital,
  type Company,
  type World,
} from "@lanes/engine";
import { saleMeetsLaunchFee } from "../saleview.js";
import { days, link, num, p, pct } from "./kit.js";

/**
 * The token's figures for the wiki (token.ts, logbook.ts, solvency.ts, trips.ts): the engine's own getters asked of a bare
 * company, as wiki/feefacts.ts does for the fees. Two sums have no getter in the engine, because it works them out inside a
 * delivery and inside the launch: a load's Miles (trips.ts deliver) and a company's share of the airdrop (token.ts
 * launchToken). They are repeated here from the config's values, and apps/web/test/tok1-wiki.test.ts holds both to a real
 * world's delivery and launch.
 */

interface Scene {
  /** Game days since the launch. */
  day?: number;
  /** FD in the exchange's pool. */
  pool?: number;
  /** Today's price against its average lately. */
  priceOfAvg?: number;
  /** Allowance the company has. */
  cleared?: number;
  sellDays?: number[];
  delivered?: number;
  weeklySpend?: number[];
}

function scene(cfg: EconomyConfig, s: Scene): { w: World; c: Company } {
  const c = { id: 1, role: "carrier", human: true, sellDays: s.sellDays ?? [], delivered: s.delivered ?? 0, weeklySpend: s.weeklySpend ?? [], boughtFdOpen: 0 } as unknown as Company;
  const pool = s.pool ?? 1;
  const w = {
    cfg,
    t: (s.day ?? 0) * cfg.time.gameMinutesPerDay,
    companies: [c],
    token: { launchDay: 0, poolUsd: pool * (s.priceOfAvg ?? 1), floorUsd: 0, priceHistory: [1] },
    ledger: { balance: (acct: string) => (acct === EXCHANGE_ACCOUNT ? pool : 0) },
    allowance: { odo: {}, cleared: { [c.id]: s.cleared ?? 0 } },
  } as unknown as World;
  return { w, c };
}

/** The game day the token launches: the last of the beta's years (step.ts: the end of that day). */
export const launchYear = (cfg: EconomyConfig): number => cfg.token.betaYears;

/** The bridge's wait, in game days, for a sale asked for `after` game days past the launch. */
export const saleWait = (cfg: EconomyConfig, after: number): number => bridgeDelayDays(scene(cfg, {}).w, after);

/** What a company can sell in a day, as a share of the pool's FD, with the price at `priceOfAvg` of its average lately. */
export const dayLimitShare = (cfg: EconomyConfig, priceOfAvg = 1): number => sellLimitShare(scene(cfg, { priceOfAvg }).w);

/** A sale of `fd` well after the launch, all of it inside the allowance where there is one: the exchange's fee, into a pool of `pool` FD, on the `nth` day of selling in the window. */
export function normalSaleRate(cfg: EconomyConfig, fd: number, pool: number, nth = 1): number {
  const day = Math.max(cfg.token.exchange.launchTax.days, cfg.token.bridge.delayDays.overDays) + 1;
  const { w, c } = scene(cfg, { day, pool, cleared: fd, sellDays: Array.from({ length: nth - 1 }, (_, i) => day - nth + 1 + i) });
  return quoteSale(w, c, fd).normalRate;
}

/** The launch fee on a buy, `after` game days past the launch (0 once it's over). */
export const buyLaunchFee = (cfg: EconomyConfig, after: number): number => launchFeeRate(scene(cfg, {}).w, cfg.token.exchange.buyFeePct, after);
export const saleMeetsLaunch = saleMeetsLaunchFee;

/** What a company keeps through the launch at most: its working capital, on this spending in its last four weeks. */
export const keptAtLaunch = (cfg: EconomyConfig, weeks: number[]): number => workingCapital(...(({ w, c }) => [w, c] as const)(scene(cfg, { weeklySpend: weeks })));

/** The factor a company's record puts on its Miles once it has delivered `delivered` loads. */
export const levelFactor = (cfg: EconomyConfig, delivered: number): number => {
  const { w, c } = scene(cfg, { delivered });
  return reputationFactor(w, c);
};

/** The Miles one load adds (trips.ts deliver), before the day's limits: `margin` is what is left of its pay after its costs, as a share. */
export function loadMiles(cfg: EconomyConfig, l: { miles: number; margin: number; late?: boolean; delivered: number }): { onTime: number; margin: number; level: number; miles: number } {
  const m = cfg.miles;
  const onTime = l.late ? m.onTime.late : m.onTime.onTime;
  const margin = Math.min(m.marginClamp[1], Math.max(m.marginClamp[0], l.margin / m.marginTarget));
  const level = levelFactor(cfg, l.delivered);
  return { onTime, margin, level, miles: l.miles * onTime * margin * level };
}

/** A company's share of the launch airdrop (token.ts launchToken): by Miles, by operating profit, together, and after the cap. */
export function airdropShare(cfg: EconomyConfig, s: { miles: number; allMiles: number; profit: number; allProfit: number }): { byMiles: number; byProfit: number; fd: number; cap: number } {
  const a = cfg.token.airdrop;
  const byMiles = (a.fd * a.weights.miles * s.miles) / s.allMiles;
  const byProfit = (a.fd * a.weights.profit * Math.max(0, s.profit)) / s.allProfit;
  const cap = a.fd * a.capShare;
  return { byMiles, byProfit, fd: Math.min(cap, byMiles + byProfit), cap };
}

/** Some of the Logbook's milestones for a carrier, each with the share of an airdrop it unlocks (logbook.ts logbookCatalogue). */
export function milestones(cfg: EconomyConfig, ids: string[]): { text: string; share: number }[] {
  const all = logbookCatalogue(scene(cfg, {}).w, "carrier");
  return ids.flatMap((id) => all.filter((m) => m.id === id)).map((m) => ({ text: m.text, share: m.share }));
}

/** Where the game's FD started (ledger.ts genesisShares), in FD, biggest first; what no share names is the treasury's. */
export function genesis(cfg: EconomyConfig): { label: string; fd: number }[] {
  const k = cfg.token.circular;
  const s = genesisShares(k);
  return [
    { label: "The game's reserve", fd: k.capFd * s.reserve },
    { label: "The treasury", fd: k.capFd * (1 - s.reserve - s.pool - s.airdrop - s.dev) },
    { label: "The team", fd: k.capFd * s.dev },
    { label: "The exchange", fd: k.capFd * s.pool },
    { label: "The airdrops", fd: k.capFd * s.airdrop },
  ]
    .filter((x) => x.fd > 0.5)
    .sort((a, b) => b.fd - a.fd);
}

/** Whether every FD was made once and what companies pay the game goes back to its reserve (token.circular). */
export const circles = (cfg: EconomyConfig): boolean => cfg.token.circular.enabled;

/** The calm part, once in each article that speaks of FD's price. */
export const PRICE_FACTS = p(
  `The people who buy and sell FD set its price. The game doesn't. The price can go down as well as up, and it can go to zero. Nothing in the game or in this wiki is a promise about what FD's price will be, or about how much you'll end up with.`,
);

/** What is true of a test world's token. */
export const TEST_WORLD = p(`In a test world, all of this is practice. The FD, the Miles and the dollars there are play money, and none of it leaves that world (${link("worlds")}).`);

/** The wait as a sentence's end: "28 days at first and 8 days later on". */
export const waitSaid = (cfg: EconomyConfig): string => {
  const d = cfg.token.bridge.delayDays;
  return `${days(d.start)} if you ask on launch day. Over the ${days(d.overDays)} after that, the wait gets shorter, down to ${days(d.end)}`;
};

/** A share with the decimals it needs: "7%", "2.5%". */
export const share = (x: number): string => pct(x, Math.abs(x * 100 - Math.round(x * 100)) < 1e-9 ? 0 : 1);
/** Points added to a rate: "1 point", "13 points". */
export const points = (x: number): string => `${num(x * 100)} percentage point${Math.round(x * 100) === 1 ? "" : "s"}`;

import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { botState, populate, restoreBotState, ruleBotHook, type BotState } from "@lanes/agents";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import {
  applyAction, auctionBidUsd, companyAccount, createWorld, dailyBridge, dailyFees, dayOf, decodeWorld, encodeWorld, EXCHANGE_ACCOUNT, fdPriceUsd, feeCeased, feeFdFor, feeFileUsd, feePriceUsd,
  formCompany, launchToken, partnerOf, sellableFd, sellRoomFd, stepHour, type Company, type World,
} from "../src/index.js";
import { NEITHER_WAY } from "./freight-ways.js";

/**
 * Four rules of the token, each a choice in the config whose default is the rule as it was: whose bids the opening auction's
 * limit counts (token.launch.auction.capPer), whose sales the day's sell limit counts (token.exchange.sellLimitPer), the
 * order the bridge serves its due requests in (token.bridge.servedBy), and the price of an FD paid for a fee before the
 * launch (token.fees.betaPriceUsd). Each alone on set-up companies, then all four in a world played through its launch.
 */
const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);
const DAY = LIVE.time.gameMinutesPerDay;
const AUCTION = "token.launch.auction.capPer";
const SELL = "token.exchange.sellLimitPer";
const SERVED = "token.bridge.servedBy";
const BETA_PRICE = "token.fees.betaPriceUsd";

/** The live levers with the sale's other charges and the fees off, and a small tranche: launch() opens a pool of 150,000 FD. */
const BASE = applyLevers(LIVE, {
  ...NEITHER_WAY,
  "token.fees.enabled": false,
  "token.exchange.allowance.enabled": false,
  "token.exchange.launchTax.enabled": false,
  "token.exchange.launchFee.enabled": false,
  "token.launch.auction.trancheFd": 150_000,
});

/** A config as one written before these keys: none of the four in it. */
function without(cfg: EconomyConfig): EconomyConfig {
  const out = structuredClone(cfg);
  for (const path of [AUCTION, SELL, SERVED, BETA_PRICE]) {
    const keys = path.split(".");
    const last = keys.pop()!;
    const node = keys.reduce((x, k) => x[k] as Record<string, unknown>, out as unknown as Record<string, unknown>);
    expect(last in node).toBe(true);
    delete node[last];
  }
  return out;
}

const world = (cfg: EconomyConfig): World => createWorld({ cfg, net, feeds: neutralFeeds, seed: 11, keepLedgerEntries: true });
const fund = (w: World, c: Company, fd: number) => w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), fd, "test");
const cash = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));

function company(w: World, name: string, role: "carrier" | "broker" = "carrier", human = false): Company {
  return formCompany(w, { name, role, homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human, grant: false });
}
/** A carrier and its owner's brokerage. */
function pair(w: World, name: string): [Company, Company] {
  const [c, b] = [company(w, name), company(w, `${name} Freight`, "broker")];
  c.partnerId = b.id;
  b.partnerId = c.id;
  return [c, b];
}
/** Launches the token now: one company's bid opens the pool with dollars. */
function launch(w: World): void {
  const seed = company(w, "Seed");
  fund(w, seed, 200_000);
  seed.milesTotal = 1_000;
  seed.usd.wallet = 1_000;
  expect(applyAction(w, seed.id, { type: "bid_auction", usd: 1_000 })).toEqual({ ok: true });
  launchToken(w);
}
const sell = (w: World, c: Company, fd: number) => applyAction(w, c.id, { type: "sell_fd", fd });
/** The FD a company sold on the world's day. */
const soldToday = (w: World, c: Company): number => (c.soldFd.day === dayOf(w.t, w.cfg) ? c.soldFd.fd : 0);

describe("the four keys", () => {
  it("are the rules as they were in the base config and in the live levers", () => {
    for (const cfg of [economyConfig, LIVE] as EconomyConfig[]) {
      const t = cfg.token;
      expect([t.launch.auction.capPer, t.exchange.sellLimitPer, t.bridge.servedBy, t.fees.betaPriceUsd]).toEqual(["company", "company", "id", 0]);
    }
  });
});

describe("token.launch.auction.capPer", () => {
  const FULL = { ok: false, reason: "the auction's limit is $1,000 per person" };
  const bid = (w: World, c: Company, usd: number) => applyAction(w, c.id, { type: "bid_auction", usd });

  it("person: a carrier and its owner's brokerage bid under one limit, whichever of the two bids first", () => {
    for (const brokerageFirst of [false, true]) {
      const w = world(applyLevers(BASE, { [AUCTION]: "person" }));
      const [c, b] = pair(w, "Alder");
      const [first, second] = brokerageFirst ? [b, c] : [c, b];
      first.usd.wallet = second.usd.wallet = 5_000;
      expect(bid(w, first, 600)).toEqual({ ok: true });
      expect([auctionBidUsd(w, first), auctionBidUsd(w, second)]).toEqual([600, 600]);
      expect(bid(w, second, 401)).toEqual(FULL);
      expect(second.usd.wallet).toBe(5_000);
      expect(bid(w, second, 400)).toEqual({ ok: true });
      for (const x of [first, second]) {
        expect(auctionBidUsd(w, x)).toBe(1_000);
        expect(bid(w, x, 1)).toEqual(FULL);
      }
      expect([first.usd.wallet, second.usd.wallet]).toEqual([4_400, 4_600]);
    }
  });

  it("person: a company's bids before its owner's second company opens count toward the limit of both", () => {
    const w = world(applyLevers(BASE, { [AUCTION]: "person" }));
    const c = company(w, "Aspen");
    c.usd.wallet = 5_000;
    expect(bid(w, c, 900)).toEqual({ ok: true });
    const b = company(w, "Aspen Freight", "broker");
    c.partnerId = b.id;
    b.partnerId = c.id;
    b.usd.wallet = 5_000;
    expect(bid(w, b, 101)).toEqual(FULL);
    expect(bid(w, b, 100)).toEqual({ ok: true });
  });

  it("person: companies of different owners each have the whole limit", () => {
    const w = world(applyLevers(BASE, { [AUCTION]: "person" }));
    const [[a], [b], c] = [pair(w, "Birch"), pair(w, "Cedar"), company(w, "Elm")] as const;
    for (const x of [a, b, c]) {
      x.usd.wallet = 5_000;
      expect(bid(w, x, 1_000)).toEqual({ ok: true });
      expect([auctionBidUsd(w, x), bid(w, x, 1)]).toEqual([1_000, FULL]);
    }
  });

  it("company, and a config without the key: each company has a limit of its own, a pair's two as well", () => {
    for (const cfg of [BASE, without(BASE)]) {
      const w = world(cfg);
      const both = pair(w, "Fir");
      for (const x of both) {
        x.usd.wallet = 5_000;
        expect(auctionBidUsd(w, x)).toBe(0);
        expect(bid(w, x, 1_000)).toEqual({ ok: true });
        expect([auctionBidUsd(w, x), bid(w, x, 1)]).toEqual([1_000, FULL]);
      }
    }
  });
});

describe("token.exchange.sellLimitPer", () => {
  const SHARE = BASE.token.exchange.dailySellShareOfPool;
  const NOW = applyLevers(BASE, { "token.bridge.enabled": false }); // a sale settles at once
  const pool = (w: World): number => w.ledger.balance(EXCHANGE_ACCOUNT);
  const OVER = { ok: false, reason: "that's over today's sell limit" };

  it("person: a carrier and its owner's brokerage sell from one day's room, whichever sells first, and the next day it is whole again", () => {
    for (const brokerageFirst of [false, true]) {
      const w = world(applyLevers(NOW, { [SELL]: "person" }));
      launch(w);
      const both = pair(w, "Hazel");
      const [first, second] = brokerageFirst ? [both[1], both[0]] : both;
      for (const x of both) fund(w, x, 50_000);
      const day = pool(w) * SHARE;
      expect(day).toBeGreaterThan(1_000);
      expect([sellRoomFd(w, first), sellRoomFd(w, second)]).toEqual([day, day]);
      expect(sell(w, first, 1_000)).toEqual({ ok: true });
      const left = pool(w) * SHARE - 1_000;
      expect(sellRoomFd(w, first)).toBeCloseTo(left, 6);
      expect(sellRoomFd(w, second)).toBeCloseTo(left, 6);
      expect(sell(w, second, left + 1)).toEqual(OVER);
      expect(sell(w, second, Math.floor(left))).toEqual({ ok: true });
      expect(sell(w, first, 200)).toEqual(OVER);
      expect(soldToday(w, first) + soldToday(w, second)).toBeLessThanOrEqual(pool(w) * SHARE + 0.01);
      w.t += DAY;
      expect([sellRoomFd(w, first), sellRoomFd(w, second)]).toEqual([pool(w) * SHARE, pool(w) * SHARE]);
      expect(sell(w, first, 200)).toEqual({ ok: true });
      w.ledger.assertBalanced();
    }
  });

  it("person: companies of different owners each have the whole day's room", () => {
    const w = world(applyLevers(NOW, { [SELL]: "person" }));
    launch(w);
    for (const x of [pair(w, "Holly")[0], pair(w, "Juniper")[1], company(w, "Larch")]) {
      fund(w, x, 50_000);
      expect(sellRoomFd(w, x)).toBeCloseTo(pool(w) * SHARE, 6);
      expect(sell(w, x, Math.floor(pool(w) * SHARE))).toEqual({ ok: true });
    }
  });

  it("company, and a config without the key: each company has a day's room of its own, a pair's two as well", () => {
    for (const cfg of [NOW, without(NOW)]) {
      const w = world(cfg);
      launch(w);
      for (const x of pair(w, "Linden")) {
        fund(w, x, 50_000);
        expect(sellRoomFd(w, x)).toBeCloseTo(pool(w) * SHARE, 6);
        expect(sell(w, x, Math.floor(pool(w) * SHARE))).toEqual({ ok: true });
      }
    }
  });

  it("through the bridge: a pair's due requests clear one day's room between them under person, and one each under company", () => {
    const sold = (cfg: EconomyConfig): { fd: number; room: number } => {
      const w = world(cfg);
      launch(w);
      const both = pair(w, "Maple");
      for (const x of both) {
        fund(w, x, 50_000);
        expect(sell(w, x, 20_000)).toEqual({ ok: true });
      }
      w.t += 40 * DAY;
      dailyBridge(w);
      return { fd: soldToday(w, both[0]) + soldToday(w, both[1]), room: pool(w) * SHARE };
    };
    const wide = applyLevers(BASE, { "token.bridge.dailyOutflowShareOfPool": 0.5 });
    const one = sold(applyLevers(wide, { [SELL]: "person" }));
    expect(one.fd).toBeGreaterThan(one.room * 0.99);
    expect(one.fd).toBeLessThanOrEqual(one.room + 0.01);
    const two = sold(wide);
    expect(two.fd).toBeGreaterThan(two.room * 1.9);
  });
});

describe("token.bridge.servedBy", () => {
  /** The game's daily cap alone: a wait of two days throughout, no limit a company, 2% of the pool a day (about 3,000 FD). */
  const CAP = applyLevers(BASE, {
    "token.exchange.dailySellShareOfPool": 0,
    "token.bridge.delayDays.start": 2,
    "token.bridge.delayDays.end": 2,
    "token.bridge.dailyOutflowShareOfPool": 0.02,
  });
  const AGE = applyLevers(CAP, { [SERVED]: "age" });
  const room = (w: World): number => w.ledger.balance(EXCHANGE_ACCOUNT) * w.cfg.token.bridge.dailyOutflowShareOfPool;
  /** The bridge's midnight `days` days on: the companies served, in order. */
  const clears = (w: World, days = 1): number[] => {
    w.t += days * DAY;
    const from = w.ledger.entries.length;
    dailyBridge(w);
    w.ledger.assertBalanced();
    return w.ledger.entries.slice(from).flatMap((e) => (e.ref.startsWith("swap:sell:") ? [Number(e.ref.slice(10))] : []));
  };

  /** Two companies' requests, the later company's the older by a day, both due before the bridge next runs; the day of the first. */
  function queue(cfg: EconomyConfig): { w: World; low: Company; high: Company; day: number } {
    const w = world(cfg);
    launch(w);
    const [low, high] = [company(w, "Oak"), company(w, "Pine")];
    for (const x of [low, high]) fund(w, x, 50_000);
    const day = dayOf(w.t, w.cfg);
    expect(sell(w, high, 4_000)).toEqual({ ok: true });
    w.t += DAY;
    expect(sell(w, low, 2_000)).toEqual({ ok: true });
    return { w, low, high, day };
  }

  it("age: when the day's cap is used up, the older request is served first though its company's id is higher, and the rest of it keeps its day and goes first the next day", () => {
    const { w, low, high, day } = queue(AGE);
    const cap = room(w);
    expect(cap).toBeGreaterThan(2_000);
    expect(cap).toBeLessThan(4_000);
    // What the older one's sale adds to the pool makes room for a sliver of the younger one.
    expect(clears(w, 3)).toEqual([high.id, low.id]);
    expect(soldToday(w, high)).toBeCloseTo(cap, 0);
    expect(soldToday(w, low)).toBeLessThan(cap * 0.02);
    expect(high.withdrawals).toEqual([{ fd: 4_000 - soldToday(w, high), day }]);
    expect(low.withdrawals).toEqual([{ fd: 2_000 - soldToday(w, low), day: day + 1 }]);
    expect(w.token.bridge.cappedDays).toBe(2); // both companies waited that day
    // The next midnight: what was left of the older one, then the younger as far as the cap goes.
    expect(clears(w)).toEqual([high.id, low.id]);
    expect(high.withdrawals).toEqual([]);
    expect(soldToday(w, low)).toBeGreaterThan(1_000);
    while (low.withdrawals.length > 0) clears(w);
    expect(w.token.bridge.clearedFd).toBeCloseTo(6_000, 1);
  });

  it("id, and a config without the key: the company with the lower id is served first, whatever day it asked", () => {
    const texts = [CAP, without(CAP)].map((cfg) => {
      const { w, low, high, day } = queue(cfg);
      const cap = room(w);
      expect(clears(w, 3)).toEqual([low.id, high.id]);
      expect([low.withdrawals, soldToday(w, low)]).toEqual([[], 2_000]);
      expect(soldToday(w, high)).toBeCloseTo(cap - 2_000, -2);
      expect(high.withdrawals).toEqual([{ fd: 4_000 - soldToday(w, high), day }]);
      clears(w);
      return encodeWorld(w);
    });
    expect(texts[0] === texts[1]).toBe(true);
  });

  it("age: requests of one day go by company id, each company's own in the order it made them, and one still inside its wait isn't served", () => {
    const w = world(applyLevers(AGE, { "token.bridge.dailyOutflowShareOfPool": 0.5 }));
    launch(w);
    const [a, b, c] = ["Rowan", "Spruce", "Teak"].map((n) => company(w, n)) as [Company, Company, Company];
    for (const x of [a, b, c]) fund(w, x, 50_000);
    expect(sell(w, c, 300)).toEqual({ ok: true });
    w.t += DAY;
    for (const [x, fd] of [[b, 100], [a, 500], [a, 400], [c, 50]] as const) expect(sell(w, x, fd)).toEqual({ ok: true });
    w.t += DAY;
    expect(sell(w, a, 70)).toEqual({ ok: true });
    const from = w.ledger.entries.length;
    expect(clears(w)).toEqual([c.id, a.id, a.id, b.id, c.id]);
    // What each took off its bridge account, fee and all.
    const off: Record<string, number> = {};
    const order = w.ledger.entries.slice(from).filter((e) => e.from.startsWith("co:bridge:"));
    for (const e of order) off[e.from] = (off[e.from] ?? 0) + e.amount;
    const ofA = order.filter((e) => e.from === `co:bridge:${a.id}`);
    expect(ofA[0]!.amount + ofA[1]!.amount).toBeCloseTo(500, 2);
    expect(Object.fromEntries(Object.entries(off).map(([k, v]) => [k, Math.round(v)]))).toEqual({ [`co:bridge:${a.id}`]: 900, [`co:bridge:${b.id}`]: 100, [`co:bridge:${c.id}`]: 350 });
    expect([a, b, c].map((x) => x.withdrawals)).toEqual([[{ fd: 70, day: dayOf(w.t, w.cfg) - 1 }], [], []]);
  });

  it("age: a company stopped for an unpaid fee still waits, and once it has paid its older request goes first", () => {
    const w = world(applyLevers(AGE, { "token.fees.enabled": true, "token.fees.dueFromCash": false }));
    launch(w);
    const low = company(w, "Willow");
    const stopped = company(w, "Yew", "carrier", true);
    for (const x of [low, stopped]) fund(w, x, 100_000);
    expect(applyAction(w, stopped.id, { type: "pay_fee", in: "fd", file: true })).toEqual({ ok: true });
    const day = dayOf(w.t, w.cfg);
    expect(sell(w, stopped, 4_000)).toEqual({ ok: true });
    w.t += DAY;
    expect(sell(w, low, 4_000)).toEqual({ ok: true });
    const due = day + w.cfg.token.fees.weekDays;
    for (let d = day; d < due; d++) {
      w.t = (d + 1) * DAY;
      dailyFees(w, d);
    }
    expect(feeCeased(w, stopped)).toBe(true);
    expect(clears(w)).toEqual([low.id]);
    expect(stopped.withdrawals).toEqual([{ fd: 4_000, day }]);
    expect(low.withdrawals[0]!.day).toBe(day + 1);
    expect(applyAction(w, stopped.id, { type: "pay_fee", in: "fd" })).toEqual({ ok: true });
    const cap = room(w);
    expect(cap).toBeLessThan(4_000);
    expect(clears(w)[0]).toBe(stopped.id);
    expect(soldToday(w, stopped)).toBeCloseTo(cap, 0);
    expect(soldToday(w, low)).toBeLessThan(cap * 0.02);
  });
});

describe("token.fees.betaPriceUsd", () => {
  const FEES = applyLevers(BASE, { "token.fees.enabled": true, "token.fees.dueFromCash": false });
  const RESERVE = "token.launch.auction.reservePriceUsd";
  const REFERENCE = FEES.token.catalogue.usdWindow.referencePriceUsd;
  const filer = (w: World): Company => {
    const c = company(w, "Zelkova", "carrier", true);
    fund(w, c, 400_000);
    return c;
  };

  it("set, it is what an FD counts for in a fee before the launch, with a reserve price or without; not set, the reserve price, else the reference price", () => {
    expect(REFERENCE).toBe(0.01);
    for (const [reserve, set, price] of [[0, 0, REFERENCE], [0.005, 0, 0.005], [0, 0.02, 0.02], [0.005, 0.02, 0.02]] as const) {
      const cfg = applyLevers(FEES, { [RESERVE]: reserve, [BETA_PRICE]: set });
      for (const x of set === 0 ? [cfg, without(cfg)] : [cfg]) {
        const w = world(x);
        const c = filer(w);
        expect([feePriceUsd(w), feeFdFor(w, 5)]).toEqual([price, 5 / price]);
        // Filing the authority takes the FD at that price.
        const usd = feeFileUsd(w, c)!;
        expect(usd).toBe(FEES.token.fees.authorityUsd);
        const before = cash(w, c);
        expect(applyAction(w, c.id, { type: "pay_fee", in: "fd", file: true })).toEqual({ ok: true });
        expect(before - cash(w, c)).toBeCloseTo(usd / price, 6);
      }
    }
  });

  it("counts for nothing after the launch: a fee's price is the pool's, and with no dollars in the pool what it is without the key", () => {
    const after = [0, 0.02].map((set) => {
      const w = world(applyLevers(FEES, { [RESERVE]: 0.005, [BETA_PRICE]: set }));
      const c = filer(w);
      expect(applyAction(w, c.id, { type: "pay_fee", in: "fd", file: true })).toEqual({ ok: true }); // a fee counted before the launch
      const before = feePriceUsd(w);
      launch(w);
      expect(feePriceUsd(w)).toBe(fdPriceUsd(w));
      const atPool = feeFdFor(w, 25);
      w.token.poolUsd = 0;
      return { before, rest: [atPool, feePriceUsd(w), feeFdFor(w, 25)] };
    });
    expect(after.map((x) => x.before)).toEqual([0.005, 0.02]);
    expect(after[1]!.rest).toEqual(after[0]!.rest);
  });
});

describe("all four set, played through the launch", () => {
  const LAUNCH = 10;
  const DAYS = 40;
  const PRICE = 0.02;
  const cfg = applyLevers(LIVE, {
    [AUCTION]: "person",
    [SELL]: "person",
    [SERVED]: "age",
    [BETA_PRICE]: PRICE,
    "unlockLadder.enabled": false,
    "unlockLadder.beta.enabled": false,
    "token.betaYears": LAUNCH / LIVE.time.daysPerSeason,
    "token.launch.auction.trancheFd": 400_000,
    // A company's limit 1% of the pool and the game's 3%, a wait of three days falling to two: both limits are reached.
    "token.bridge.dailyOutflowShareOfPool": 0.03,
    "token.bridge.delayDays.start": 3,
    "token.bridge.delayDays.end": 2,
    "token.bridge.delayDays.overDays": 20,
  });
  const at = buildNetwork(hubs, cfg);
  const text = (w: World): string => encodeWorld(w, botState(w));
  const named = (w: World, name: string): Company => w.companies.find((c) => c.name === name)!;
  const ok = { ok: true };

  /** A world of stand-ins with three people's companies in it: a carrier with a brokerage, and two carriers. */
  function start(): World {
    const w = createWorld({ cfg, net: at, feeds: neutralFeeds, seed: 21 });
    populate(w, { freeOwnerOperators: 25, fleets: 0, brokers: 0, standIns: true } as never);
    for (const name of ["Low", "Owner", "High"]) {
      const c = formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
      fund(w, c, 300_000);
      c.usd.wallet = 3_000;
    }
    const c = named(w, "Owner");
    expect(applyAction(w, c.id, { type: "form_brokerage", name: "Owner Freight", capitalFd: 110_000 })).toEqual(ok);
    partnerOf(w, c)!.usd.wallet = 3_000;
    return w;
  }

  /** What the three people do at the start of a day, from the world alone, so a restored one does the same. */
  function orders(w: World): void {
    const day = dayOf(w.t, w.cfg);
    const [low, owner, high] = [named(w, "Low"), named(w, "Owner"), named(w, "High")];
    const brokerage = partnerOf(w, owner)!;
    if (day === 4) {
      const limit = { ok: false, reason: "the auction's limit is $1,000 per person" };
      expect(applyAction(w, brokerage.id, { type: "bid_auction", usd: 700 })).toEqual(ok);
      expect(applyAction(w, owner.id, { type: "bid_auction", usd: 400 })).toEqual(limit);
      expect(applyAction(w, owner.id, { type: "bid_auction", usd: 300 })).toEqual(ok);
      for (const c of [low, high]) expect(applyAction(w, c.id, { type: "bid_auction", usd: 1_000 })).toEqual(ok);
    }
    if (day === 6) {
      const before = cash(w, owner);
      const usd = feeFileUsd(w, owner)!;
      expect(applyAction(w, owner.id, { type: "pay_fee", in: "fd", file: true })).toEqual(ok);
      expect(before - cash(w, owner)).toBeCloseTo(usd / PRICE, 1);
    }
    if (day === LAUNCH) for (const c of [low, owner, high]) expect(applyAction(w, c.id, { type: "pay_fee", in: "fd", file: true })).toEqual(ok);
    // The later company asks first, the pair and the first a day after, then all of them every fifth day.
    const asks = day === LAUNCH ? [high] : day === LAUNCH + 1 || (day > LAUNCH && day % 5 === 0) ? [low, owner, brokerage, high] : [];
    for (const c of asks) {
      const fd = Math.floor(sellableFd(w, c) / 3);
      if (fd > 100) expect(applyAction(w, c.id, { type: "sell_fd", fd })).toEqual(ok);
    }
  }

  function day(w: World): void {
    orders(w);
    for (let h = 0; h < 24; h++) stepHour(w, ruleBotHook);
  }

  it(`${DAYS} days: the ledger is at zero each day, a pair keeps to one auction limit and one day's room, an older request goes first, one seed played twice is equal, and a world saved in the middle and restored plays on the same`, () => {
    const [a, b] = [start(), start()];
    let restored: World | null = null;
    const K = cfg.token;
    const reached = { room: 0, cap: 0, older: 0 };
    // The most FD the exchange held in the hour: a midnight's sales are held to shares of what it holds as each settles.
    let pool = 0;
    const post = a.ledger.post.bind(a.ledger);
    a.ledger.post = (...x) => {
      const fd = post(...x);
      pool = Math.max(pool, a.ledger.balance(EXCHANGE_ACCOUNT));
      return fd;
    };
    for (let d = 0; d < DAYS; d++) {
      pool = 0;
      day(a);
      day(b);
      const now = text(a);
      expect(text(b) === now).toBe(true);
      if (restored) {
        day(restored);
        expect(text(restored) === now).toBe(true);
      }
      if (d === LAUNCH + 5) {
        expect(a.companies.some((c) => c.withdrawals.length > 0)).toBe(true); // saved with requests waiting
        const { w: r, extras } = decodeWorld(now, { cfg, net: at, feeds: a.feeds });
        restoreBotState(r, extras as BotState);
        restored = r;
      }
      a.ledger.assertBalanced();
      const owner = named(a, "Owner");
      const brokerage = partnerOf(a, owner)!;
      if (a.token.launchDay === null) {
        expect(feePriceUsd(a)).toBe(PRICE);
        expect(auctionBidUsd(a, owner)).toBe(auctionBidUsd(a, brokerage));
        expect(auctionBidUsd(a, owner)).toBeLessThanOrEqual(1_000);
        continue;
      }
      expect(feePriceUsd(a)).toBeCloseTo(fdPriceUsd(a), 12);
      // The midnight just passed, its due requests cleared.
      const both = soldToday(a, owner) + soldToday(a, brokerage);
      expect(both).toBeLessThanOrEqual(pool * K.exchange.dailySellShareOfPool + 0.02);
      if (both > pool * K.exchange.dailySellShareOfPool * 0.95) reached.room++;
      const out = a.token.bridge.dayOut.day === dayOf(a.t, cfg) ? a.token.bridge.dayOut.fd : 0;
      expect(out).toBeLessThanOrEqual(pool * K.bridge.dailyOutflowShareOfPool + 0.02);
      const capped = out > pool * K.bridge.dailyOutflowShareOfPool * 0.95;
      if (capped) reached.cap++;
      // With the game's room used up, the older request of the later company cleared where the first company's did not.
      if (capped && soldToday(a, named(a, "High")) > 0 && soldToday(a, named(a, "Low")) === 0 && (named(a, "Low").withdrawals[0]?.day ?? Infinity) <= dayOf(a.t, cfg) - K.bridge.delayDays.start) reached.older++;
    }
    expect(a.token.launchDay).toBe(LAUNCH);
    expect(restored).not.toBeNull();
    expect(a.token.bridge.clearedFd).toBeGreaterThan(0);
    expect(a.token.bridge.cappedDays).toBeGreaterThan(0);
    expect(reached.room).toBeGreaterThan(0);
    expect(reached.cap).toBeGreaterThan(0);
    expect(reached.older).toBeGreaterThan(0);
  }, 600_000);
});

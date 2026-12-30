import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { botState, populate, restoreBotState, ruleBotHook, type BotState } from "@lanes/agents";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import {
  addTruck, airdropLimitFd, airdropMostFd, applyAction, companyAccount, createWorld, dailyBridge, dayOf, decodeWorld, encodeWorld, EXCHANGE_ACCOUNT, formCompany, launchToken, milesDayLimit, moveTrucks,
  noteHaul, partnerOf, profitTaxFreeFd, seasonAirdrop, sellableFd, sellLimitFd, sellLimitShare, sellRoomFd, stepHour, sweepWorkingTrucks, weeklyToken, workingTrucksOf, type Company, type Truck, type World,
} from "../src/index.js";
import { testLoad } from "./engine-kit.js";
import { NEITHER_WAY } from "./freight-ways.js";
import { gameRunWorld } from "./game-run-world.js";

/**
 * Four limits that can grow with a company, each by a key of the config that is 0 by default, where the limit is the same
 * for every company: the Miles of a day (miles.dailyCapPerTruck), the week's profit free of the profit tax
 * (token.profitTaxAllowancePerTruckFd), the FD sold in a day (token.exchange.sellLimitTrucks, with
 * sellLimitMaxShareOfPool) and the most of an airdrop (token.airdrop.capOverEqual). The first three go by a company's
 * working trucks (workingTrucks.ts workingTrucksOf), the last by the number of companies with a part in the pot.
 */
const MILES = "miles.dailyCapPerTruck";
const TAX = "token.profitTaxAllowancePerTruckFd";
const SELL = "token.exchange.sellLimitTrucks";
const SELL_MAX = "token.exchange.sellLimitMaxShareOfPool";
const DROP = "token.airdrop.capOverEqual";
/** The keys at the values they are first tested at. */
const SET = { [MILES]: 300, [TAX]: 1_700, [SELL]: 3, [DROP]: 3 };

const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);
const DAY = LIVE.time.gameMinutesPerDay;
/**
 * The live levers with room for fleets of any size, the sale's other charges and the fees off, a sale settled at once, and a
 * small tranche: launch() opens a pool of 150,000 FD.
 */
const BASE = applyLevers(LIVE, {
  ...NEITHER_WAY,
  "company.maxTrucks": 100,
  "token.staking.enabled": false,
  "token.catalogue.enabled": false,
  "breakdowns.per1000MiNew": 0,
  "token.fees.enabled": false,
  "token.exchange.allowance.enabled": false,
  "token.exchange.launchTax.enabled": false,
  "token.exchange.launchFee.enabled": false,
  "token.bridge.enabled": false,
  "token.launch.auction.trancheFd": 150_000,
});
const FLAT = { miles: BASE.miles.dailyCapPerCompany, tax: BASE.token.profitTaxAllowanceFd, share: BASE.token.airdrop.capShare };

/** A config as one written before these keys: none of the five in it. */
function without(cfg: EconomyConfig): EconomyConfig {
  const out = structuredClone(cfg);
  for (const path of [MILES, TAX, SELL, SELL_MAX, DROP]) {
    const keys = path.split(".");
    const last = keys.pop()!;
    const node = keys.reduce((x, k) => x[k] as Record<string, unknown>, out as unknown as Record<string, unknown>);
    expect(last in node).toBe(true);
    delete node[last];
  }
  return out;
}

const world = (levers: Record<string, unknown> = {}, cfg = BASE): World => createWorld({ cfg: applyLevers(cfg, levers), net, feeds: neutralFeeds, seed: 11, keepLedgerEntries: true });
const company = (w: World, name: string, role: "carrier" | "broker" = "carrier"): Company => formCompany(w, { name, role, homeHubId: "DAL", strategy: "test", orders: [], freePath: false, grant: false });
const van = (w: World, c: Company): Truck => addTruck(w, c, "owned", "workhorse", "van");
const fund = (w: World, c: Company, fd: number) => w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), fd, "test");
/** A carrier and its owner's brokerage. */
function pair(w: World, name: string, working = 0): [Company, Company] {
  const [c, b] = [fleet(w, name, working), company(w, `${name} Freight`, "broker")];
  c.partnerId = b.id;
  b.partnerId = c.id;
  return [c, b];
}
/** A carrier with `working` trucks that hauled the bar's miles today and `idle` that hauled nothing; night() then counts them. */
function fleet(w: World, name: string, working: number, idle = 0): Company {
  const c = company(w, name);
  for (let i = 0; i < working; i++) noteHaul(w, van(w, c), w.cfg.freight.workingTrucks.barMiles);
  for (let i = 0; i < idle; i++) van(w, c);
  return c;
}
/** The day's end: each truck's weight for the day to come. */
function night(w: World, days = 1): void {
  for (let i = 0; i < days; i++) {
    sweepWorkingTrucks(w, dayOf(w.t, w.cfg));
    w.t += DAY;
  }
}
const trucksOf = (w: World, c: Company): Truck[] => w.trucksByCompany.get(c.id)!;
/** Launches the token now: one company's bid opens the pool with dollars. */
function launch(w: World): void {
  const seed = company(w, "Seed");
  fund(w, seed, 200_000);
  seed.milesTotal = 1_000;
  seed.usd.wallet = 1_000;
  expect(applyAction(w, seed.id, { type: "bid_auction", usd: 1_000 })).toEqual({ ok: true });
  launchToken(w);
}
const pool = (w: World): number => w.ledger.balance(EXCHANGE_ACCOUNT);
const sell = (w: World, c: Company, fd: number) => applyAction(w, c.id, { type: "sell_fd", fd });
const taxed = (w: World, c: Company): number => w.ledger.entries.filter((e) => e.ref === `tax:${c.id}`).reduce((s, e) => s + e.amount, 0);

let lane = 0;
/** Each of the company's trucks delivers one load of `miles`, each on a lane of its own; the Miles the company is granted. */
function deliver(w: World, c: Company, miles: number, trucks = trucksOf(w, c)): number {
  const before = c.milesTotal;
  for (const t of trucks) {
    const l = testLoad(w, { id: lane++, origin: 0, dest: 1, miles });
    Object.assign(l, { status: "assigned", carrierId: c.id, truckId: t.id, clearedRate: l.refRate, booked: true, dueT: w.t + 1, latestDeliveryT: w.t + DAY });
    w.loads.set(l.id, l);
    Object.assign(t, { loadId: l.id, status: "unloading", dwellMin: 1, hub: 1, targetHub: 1, place: l.destPlace, targetPlace: l.destPlace, remainingMi: 0 });
  }
  moveTrucks(w);
  for (const t of trucks) expect(t.loadId).toBeNull();
  return c.milesTotal - before;
}

describe("the keys", () => {
  it("are 0 in the base config and in the live levers, with a ceiling of 1% of the pool for the selling limit", () => {
    for (const cfg of [economyConfig, LIVE, gameRunWorld()] as EconomyConfig[]) {
      const t = cfg.token;
      expect([cfg.miles.dailyCapPerTruck, t.profitTaxAllowancePerTruckFd, t.exchange.sellLimitTrucks, t.exchange.sellLimitMaxShareOfPool, t.airdrop.capOverEqual]).toEqual([0, 0, 0, 0.01, 0]);
    }
  });

  it("at 0, and in a config without them, each limit is the same for a company of any size", () => {
    for (const cfg of [BASE, without(BASE)]) {
      const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 11 });
      launch(w);
      const all = [1, 3, 10, 30].map((n) => fleet(w, `Fleet ${n}`, n));
      night(w);
      expect(all.map((c) => workingTrucksOf(w, c))).toEqual([1, 3, 10, 30]);
      for (const c of all) {
        expect(milesDayLimit(w, c)).toBe(3_000);
        expect(profitTaxFreeFd(w, c)).toBe(5_000);
        expect(sellLimitFd(w, c)).toBe(pool(w) * 0.01);
        expect(sellRoomFd(w, c)).toBe(pool(w) * 0.01);
      }
      for (const n of [0, 1, 5, 500]) expect(airdropLimitFd(w, 10_000_000, n)).toBe(100_000);
      expect(airdropMostFd(w)).toBe(100_000);
    }
  });
});

describe("a company's working trucks", () => {
  it("are its trucks' weights added up: a truck at half the bar counts a half, an idle one nothing, and a parked, listed or retired one nothing whatever it hauled", () => {
    const w = world();
    const c = fleet(w, "Alder", 6, 4);
    noteHaul(w, trucksOf(w, c)[6]!, 1_000);
    night(w);
    expect(workingTrucksOf(w, c)).toBe(6.5);
    for (const [i, status] of (["parked", "listed", "retired"] as const).entries()) {
      trucksOf(w, c)[i]!.status = status;
      expect(workingTrucksOf(w, c)).toBe(5.5 - i);
    }
  });

  it("count a truck new to the company today from its first load in hand", () => {
    const w = world();
    const [a, b] = [fleet(w, "Aspen", 2), fleet(w, "Birch", 0)];
    night(w);
    const bought = van(w, b);
    expect(workingTrucksOf(w, b)).toBe(0);
    bought.loadId = 4_242;
    expect(workingTrucksOf(w, b)).toBe(1);
    // One that changes company leaves the first one's count, and what it hauled there stays behind.
    const moved = trucksOf(w, a).pop()!;
    moved.companyId = b.id;
    trucksOf(w, b).push(moved);
    expect([workingTrucksOf(w, a), workingTrucksOf(w, b)]).toEqual([1, 1]);
    moved.loadId = 4_243;
    expect(workingTrucksOf(w, b)).toBe(2);
  });

  it("are none for a brokerage, and every truck in service with freight.workingTrucks off", () => {
    const w = world({ "freight.workingTrucks.enabled": false });
    const [c, b] = pair(w, "Cedar", 3);
    van(w, c);
    expect([workingTrucksOf(w, c), workingTrucksOf(w, b)]).toEqual([4, 0]);
    trucksOf(w, c)[0]!.status = "parked";
    expect(workingTrucksOf(w, c)).toBe(3);
  });
});

describe("miles.dailyCapPerTruck: the Miles a company is granted in a day", () => {
  it("at 300, a company of 1, 3 or 10 working trucks has the flat 3,000 and one of 30 has 9,000; idle trucks add nothing", () => {
    const w = world({ [MILES]: 300 });
    const plain = [1, 3, 10, 30].map((n) => fleet(w, `Plain ${n}`, n));
    const idle = [1, 3, 10, 30].map((n) => fleet(w, `Idle ${n}`, n, 30));
    const [c, b] = pair(w, "Pair", 12);
    night(w);
    for (const all of [plain, idle]) expect(all.map((x) => milesDayLimit(w, x))).toEqual([3_000, 3_000, 3_000, 9_000]);
    expect([milesDayLimit(w, c), milesDayLimit(w, b)]).toEqual([3_600, 3_000]); // the rule is a company's: a brokerage has no trucks
  });

  it("follows the trucks: one that starts working raises it at the day's end, and one that stops leaves it when its miles are 30 days old", () => {
    const w = world({ [MILES]: 300 });
    const c = fleet(w, "Dogwood", 20, 1);
    night(w);
    expect(milesDayLimit(w, c)).toBe(6_000);
    noteHaul(w, trucksOf(w, c)[20]!, 2_000);
    expect(milesDayLimit(w, c)).toBe(6_000);
    night(w);
    expect(milesDayLimit(w, c)).toBe(6_300);
    // The first twenty haul no more: they count through the window, then only the last to start does.
    night(w, 28);
    expect(milesDayLimit(w, c)).toBe(6_300);
    night(w);
    expect(workingTrucksOf(w, c)).toBe(1);
    expect(milesDayLimit(w, c)).toBe(3_000);
  });

  it("deliveries are granted up to it and no further, and the next day has its whole limit again", () => {
    const granted = (levers: Record<string, unknown>): number[] => {
      const w = world({ "miles.reputationRange": [1, 1], ...levers });
      const c = fleet(w, "Elm", 30);
      night(w);
      const day = [deliver(w, c, 200), deliver(w, c, 200), deliver(w, c, 200)];
      night(w);
      return [...day, deliver(w, c, 200)];
    };
    // 30 loads of 200 miles, each worth 200 × 1.2 for its margin: 7,200 Miles a round.
    const free = granted({ "miles.dailyCapPerCompany": 1e9 });
    for (const x of free) expect(x).toBeCloseTo(7_200, 6);
    expect(granted({})).toEqual([3_000, 0, 0, 3_000]);
    const by = granted({ [MILES]: 300 });
    expect(by[0]).toBeCloseTo(7_200, 6);
    expect(by[1]).toBeCloseTo(1_800, 6);
    expect(by[2]).toBe(0);
    expect(by[3]).toBeCloseTo(7_200, 6);
  });
});

describe("token.profitTaxAllowancePerTruckFd: the week's profit free of the profit tax", () => {
  it("at 1,700, is the flat 5,000 for 1 working truck, 5,100 for 3, 17,000 for 10 and 51,000 for 30; idle trucks add nothing", () => {
    const w = world({ [TAX]: 1_700 });
    const plain = [1, 3, 10, 30].map((n) => fleet(w, `Plain ${n}`, n));
    const idle = [1, 3, 10, 30].map((n) => fleet(w, `Idle ${n}`, n, 30));
    night(w);
    for (const all of [plain, idle]) expect(all.map((x) => profitTaxFreeFd(w, x))).toEqual([5_000, 5_100, 17_000, 51_000]);
    // Ten trucks stop: gone from the count once their miles are 30 days old. One of them starts again.
    const c = plain[2]!;
    night(w, 29);
    expect(profitTaxFreeFd(w, c)).toBe(17_000);
    night(w);
    expect(profitTaxFreeFd(w, c)).toBe(5_000);
    for (const t of trucksOf(w, c).slice(0, 4)) noteHaul(w, t, 2_000);
    night(w);
    expect(profitTaxFreeFd(w, c)).toBe(6_800);
  });

  it("the week's tax is on the profit above it, and a losing week pays nothing", () => {
    for (const [levers, free] of [[{}, 5_000], [{ [TAX]: 1_700 }, 17_000]] as const) {
      const w = world(levers);
      launch(w);
      const [c, loser] = [fleet(w, "Fir", 10), fleet(w, "Gum", 10)];
      night(w);
      for (const x of [c, loser]) fund(w, x, 100_000);
      c.operating.revenueFd += 40_000;
      loser.operating.costFd += 40_000;
      weeklyToken(w);
      expect(taxed(w, c)).toBeCloseTo((40_000 - free) * w.token.profitTaxRate, 2);
      expect(taxed(w, loser)).toBe(0);
      c.operating.revenueFd += free;
      weeklyToken(w);
      expect(taxed(w, c)).toBeCloseTo((40_000 - free) * w.token.profitTaxRate, 2); // a week at the line pays nothing more
      w.ledger.assertBalanced();
    }
  });

  it("a carrier and its owner's brokerage share one, by the carrier's trucks, whichever of the two earned the profit", () => {
    for (const [mine, theirs] of [[30_000, 0], [0, 30_000], [18_000, 12_000], [40_000, -10_000]] as const) {
      const w = world({ [TAX]: 1_700 });
      launch(w);
      const [c, b] = pair(w, "Hazel", 10);
      night(w);
      expect([profitTaxFreeFd(w, c), profitTaxFreeFd(w, b)]).toEqual([17_000, 17_000]);
      for (const x of [c, b]) fund(w, x, 100_000);
      c.operating.revenueFd += mine;
      b.operating.revenueFd += theirs;
      weeklyToken(w);
      expect(taxed(w, c) + taxed(w, b)).toBeCloseTo((30_000 - 17_000) * w.token.profitTaxRate, 1);
    }
  });
});

describe("token.exchange.sellLimitTrucks: the FD a company sells in a day", () => {
  /** A limit of 0.1% of the pool, so there is room under the ceiling for it to grow. */
  const LOW = { "token.exchange.dailySellShareOfPool": 0.001, "token.exchange.fallingLimit.enabled": false };

  it("at 3, is the share of the pool times the working trucks over 3: never under the share, never raised past 1% of the pool; idle trucks add nothing", () => {
    const w = world({ ...LOW, [SELL]: 3 });
    launch(w);
    const plain = [1, 3, 10, 30].map((n) => fleet(w, `Plain ${n}`, n));
    const idle = [1, 3, 10, 30].map((n) => fleet(w, `Idle ${n}`, n, 30));
    const over = fleet(w, "Over", 60);
    night(w);
    for (const all of [plain, idle]) for (const [i, x] of [0.001, 0.001, 0.01 / 3, 0.01].entries()) expect(sellLimitFd(w, all[i]!)).toBeCloseTo(pool(w) * x, 6);
    expect(sellLimitFd(w, over)).toBeCloseTo(pool(w) * 0.01, 6);
    for (const [i, t] of trucksOf(w, plain[2]!).entries()) if (i < 4) t.status = "listed";
    expect(sellLimitFd(w, plain[2]!)).toBeCloseTo(pool(w) * 0.002, 6);
  });

  it("in a config without sellLimitMaxShareOfPool the ceiling is 1% of the pool", () => {
    const cfg = applyLevers(BASE, { ...LOW, [SELL]: 3 });
    delete (cfg.token.exchange as { sellLimitMaxShareOfPool?: number }).sellLimitMaxShareOfPool;
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 11 });
    launch(w);
    const [under, over] = [fleet(w, "Hickory", 24), fleet(w, "Hornbeam", 60)];
    night(w);
    expect(sellLimitFd(w, under)).toBeCloseTo(pool(w) * 0.008, 6);
    expect(sellLimitFd(w, over)).toBeCloseTo(pool(w) * 0.01, 6); // 60 trucks over 3, times 0.1%, is 2%
  });

  it("a share already at or over the ceiling stays as it is; one the falling price has tightened rises with the trucks, up to the ceiling", () => {
    for (const share of [0.01, 0.02]) {
      const w = world({ [SELL]: 3, "token.exchange.dailySellShareOfPool": share });
      launch(w);
      const [small, big] = [fleet(w, "Holly", 3), fleet(w, "Ivy", 30)];
      night(w);
      w.token.priceHistory = Array(7).fill(1e-9); // the price over its average
      expect(sellLimitShare(w)).toBe(share);
      expect([sellLimitFd(w, small), sellLimitFd(w, big)]).toEqual([pool(w) * share, pool(w) * share]);
      w.token.priceHistory = Array(7).fill(1e9); // far under it: a quarter of the share
      const tight = share * w.cfg.token.exchange.fallingLimit.minShare;
      expect(sellLimitFd(w, small)).toBeCloseTo(pool(w) * tight, 6);
      expect(sellLimitFd(w, big)).toBeCloseTo(pool(w) * 0.01, 6);
    }
  });

  it("sales clear up to it and no further, at once and through the bridge", () => {
    const w = world({ ...LOW, [SELL]: 3 });
    launch(w);
    const c = fleet(w, "Juniper", 15);
    night(w);
    fund(w, c, 50_000);
    const room = sellRoomFd(w, c);
    expect(room).toBeCloseTo(pool(w) * 0.005, 6);
    expect(sell(w, c, room + 1)).toEqual({ ok: false, reason: "that's over today's sell limit" });
    expect(sell(w, c, Math.floor(room / 2))).toEqual({ ok: true });
    expect(sellRoomFd(w, c)).toBeCloseTo(pool(w) * 0.005 - Math.floor(room / 2), 6);

    const cleared = (levers: Record<string, unknown>): number => {
      const v = world({ ...LOW, "token.bridge.enabled": true, "token.bridge.dailyOutflowShareOfPool": 0.5, ...levers });
      launch(v);
      const x = fleet(v, "Larch", 15);
      fund(v, x, 50_000);
      expect(sell(v, x, 20_000)).toEqual({ ok: true });
      v.t += 40 * DAY;
      for (const t of trucksOf(v, x)) noteHaul(v, t, 2_000);
      night(v);
      dailyBridge(v);
      expect(x.soldFd.day).toBe(dayOf(v.t, v.cfg));
      return x.soldFd.fd;
    };
    expect(cleared({ [SELL]: 3 }) / cleared({})).toBeCloseTo(5, 2);
  });

  it("with sellLimitPer person, a pair's one limit goes by the pair's trucks and both sell from it; with company, the brokerage has the share alone", () => {
    for (const per of ["person", "company"] as const) {
      const w = world({ ...LOW, [SELL]: 3, "token.exchange.sellLimitPer": per });
      launch(w);
      const [c, b] = pair(w, "Linden", 12);
      night(w);
      for (const x of [c, b]) fund(w, x, 50_000);
      const [day, alone] = [pool(w) * 0.004, pool(w) * 0.001];
      expect(sellRoomFd(w, c)).toBeCloseTo(day, 6);
      expect(sellRoomFd(w, b)).toBeCloseTo(per === "person" ? day : alone, 6);
      expect(sell(w, b, 100)).toEqual({ ok: true });
      expect(sellRoomFd(w, c)).toBeCloseTo(pool(w) * 0.004 - (per === "person" ? 100 : 0), 6);
      expect(sellRoomFd(w, b)).toBeCloseTo(pool(w) * (per === "person" ? 0.004 : 0.001) - 100, 6);
    }
  });
});

describe("token.airdrop.capOverEqual: the most one company gets of an airdrop", () => {
  const POT = BASE.token.airdrop.fd;
  /** `n` carriers with a part, the first with `big` times the Miles of each other one, and one with none. */
  function made(w: World, n: number, big: number): Company[] {
    const all = Array.from({ length: n }, (_, i) => company(w, `Company ${i}`));
    for (const [i, c] of all.entries()) c.milesTotal = i === 0 ? big * 1_000 : 1_000;
    company(w, "Newcomer");
    return all;
  }
  const byMiles = BASE.token.airdrop.weights.miles;

  it("at 3, is three equal shares with few companies, 1% of the pot with 300 or more, and never over the pot", () => {
    const w = world({ [DROP]: 3 });
    expect([1, 2, 3, 4, 20, 100, 299].map((n) => airdropLimitFd(w, POT, n) / POT)).toEqual([1, 1, 1, 0.75, 0.15, 0.03, 3 / 299]);
    for (const n of [300, 301, 5_000]) expect(airdropLimitFd(w, POT, n)).toBe(POT * FLAT.share);
  });

  it("the launch holds each company to it: 20 companies with a part, one with ten times the Miles of each other", () => {
    for (const [levers, most] of [[{}, FLAT.share], [{ [DROP]: 3 }, 3 / 20], [{ [DROP]: 12 }, 12 / 20]] as const) {
      const w = world(levers);
      const all = made(w, 20, 10);
      const [big, one] = [(byMiles * 10) / 29, byMiles / 29]; // of the pot, by Miles alone
      expect(airdropMostFd(w)).toBeCloseTo(POT * most, 4); // before the launch, the page's figure
      launchToken(w);
      expect(all[0]!.airdrop!.totalFd).toBeCloseTo(POT * Math.min(most, big), 4);
      for (const c of all.slice(1)) expect(c.airdrop!.totalFd).toBeCloseTo(POT * Math.min(most, one), 4);
      expect(w.companies.at(-1)!.airdrop).toBeNull();
      const paid = all.reduce((s, c) => s + c.airdrop!.totalFd, 0);
      expect(w.token.launch!.airdropAllocatedFd).toBeCloseTo(paid, 4);
      expect(w.token.launch!.unallocatedByCapFd).toBeCloseTo(POT - paid, 4);
      w.ledger.assertBalanced();
    }
  });

  it("with 400 companies it is 1% of the pot, as without the key", () => {
    const share = (levers: Record<string, unknown>): number[] => {
      const w = world(levers);
      const all = made(w, 400, 50);
      launchToken(w);
      return all.map((c) => c.airdrop!.totalFd);
    };
    const [on, off] = [share({ [DROP]: 3 }), share({})];
    expect(on).toEqual(off);
    expect(on[0]).toBe(POT * FLAT.share);
  });

  it("a company with no part doesn't count, one being wound up doesn't, and an owner's two companies count once", () => {
    const w = world({ [DROP]: 3 });
    const all = made(w, 10, 1);
    const [c, b] = pair(w, "Maple");
    c.milesTotal = 500;
    b.milesTotal = 500;
    expect(airdropMostFd(w)).toBeCloseTo((POT * 3) / 11, 4);
    all[9]!.liquidatingSince = 0;
    expect(airdropMostFd(w)).toBeCloseTo((POT * 3) / 10, 4);
    launchToken(w);
    expect(c.airdrop!.totalFd).toBeCloseTo((POT * byMiles) / 10, 4);
    expect(b.airdrop).toBeNull();
  });

  it("a later season's pot is held the same way, by the companies with a part in that season", () => {
    for (const [levers, most] of [[{}, FLAT.share], [{ [DROP]: 3 }, 3 / 8]] as const) {
      const w = world(levers);
      const all = made(w, 20, 1);
      launchToken(w);
      const had = all.map((c) => c.airdrop!.totalFd);
      for (const [i, c] of all.slice(0, 8).entries()) c.milesTotal += i === 0 ? 13_000 : 1_000;
      seasonAirdrop(w);
      const pot = w.cfg.token.airdrop.laterSeasons[0]!;
      const got = all.map((c, i) => c.airdrop!.totalFd - had[i]!);
      expect(got[0]).toBeCloseTo(pot * Math.min(most, byMiles * 0.65), 4);
      expect(got[1]).toBeCloseTo(pot * Math.min(most, byMiles * 0.05), 4);
      expect(got.slice(8).every((x) => x === 0)).toBe(true);
    }
  });
});

describe("a company of 30 working trucks and companies of 3, with the keys at their first values", () => {
  /** A company of 30 working trucks and ten companies of 3, each truck counted. */
  function fleets(levers: Record<string, unknown>, afterLaunch = false): { w: World; thirty: Company; threes: Company[] } {
    const w = world({ "miles.reputationRange": [1, 1], ...levers });
    if (afterLaunch) launch(w);
    const thirty = fleet(w, "Thirty", 30);
    const threes = Array.from({ length: 10 }, (_, i) => fleet(w, `Three ${i}`, 3));
    night(w);
    return { w, thirty, threes };
  }

  it("miles.dailyCapPerTruck at 300: a day's limit is 9,000 Miles for 30 working trucks and 3,000 for 3; at 0 it is 3,000 for both", () => {
    const { w, thirty, threes } = fleets({ [MILES]: 300 });
    const a = deliver(w, thirty, 250); // 250 miles × 1.2 for the margin: 300 Miles a truck, 30 × 300 in all
    const b = threes.reduce((s, c) => s + deliver(w, c, 250), 0); // 3 × 300 for each of the ten
    expect(a).toBeCloseTo(9_000, 6);
    expect(b).toBeCloseTo(9_000, 6);
    const off = fleets({});
    expect(deliver(off.w, off.thirty, 250)).toBe(3_000);
    expect(off.threes.reduce((s, c) => s + deliver(off.w, c, 250), 0)).toBeCloseTo(9_000, 6);
  });

  it("miles.dailyCapPerTruck at 1,000: a day's limit is 30,000 Miles for 30 working trucks and 3,000 for 3", () => {
    for (const miles of [250, 500, 900]) {
      const { w, thirty, threes } = fleets({ [MILES]: FLAT.miles / 3 });
      const a = deliver(w, thirty, miles);
      expect(a).toBeCloseTo(Math.min(30 * 1.2 * miles, 30_000), 4);
      expect(threes.reduce((s, c) => s + deliver(w, c, miles), 0)).toBeCloseTo(a, 4);
    }
  });

  it("token.profitTaxAllowancePerTruckFd at 1,700: a week's profit is free of the profit tax up to 51,000 FD for 30 working trucks and 5,100 for 3, and taxed above it", () => {
    const { w, thirty, threes } = fleets({ [TAX]: 1_700 }, true);
    expect(profitTaxFreeFd(w, thirty)).toBe(51_000);
    expect(threes.reduce((s, c) => s + profitTaxFreeFd(w, c), 0)).toBe(51_000); // 10 × 5,100
    for (const c of [thirty, ...threes]) {
      fund(w, c, 100_000);
      c.operating.revenueFd += trucksOf(w, c).length * 2_500;
    }
    weeklyToken(w);
    expect(taxed(w, thirty)).toBeCloseTo(30 * 800 * w.token.profitTaxRate, 1); // 2,500 − 1,700 a truck
    expect(threes.reduce((s, c) => s + taxed(w, c), 0)).toBeCloseTo(taxed(w, thirty), 1);
  });

  it("token.exchange.sellLimitTrucks at 3, the share at 1% of the pool: a day's limit is 1% for 3 working trucks, and for 30 it is 10% under a ceiling of 10% and 1% under a ceiling of 1%", () => {
    for (const max of [0.1, 0.01]) {
      const { w, thirty, threes } = fleets({ [SELL]: 3, [SELL_MAX]: max }, true);
      expect(sellLimitFd(w, thirty)).toBeCloseTo(pool(w) * max, 6);
      expect(threes.reduce((s, c) => s + sellLimitFd(w, c), 0)).toBeCloseTo(pool(w) * 0.1, 6); // 10 × 1%
    }
  });

  it("token.airdrop.capOverEqual: the most a company gets is 1% of the pot at 0, 3 equal shares at 3 and 6 at 6, and a company of 30 working trucks or of 3 is given its part up to that", () => {
    // Every truck has the same Miles: one company of 30 trucks or ten of 3, and 90 others of 3 trucks. What the first are given, in all.
    const given = (over: number, trucks: 3 | 30): number => {
      const w = world({ [DROP]: over });
      const fleets = Array.from({ length: 30 / trucks }, (_, i) => company(w, `Fleet ${i}`));
      for (const c of fleets) c.milesTotal = trucks * 1_000;
      for (let i = 0; i < 90; i++) company(w, `Other ${i}`).milesTotal = 3_000;
      launchToken(w);
      return fleets.reduce((s, c) => s + c.airdrop!.totalFd, 0) / BASE.token.airdrop.fd;
    };
    const part = BASE.token.airdrop.weights.miles * 0.1; // 30 trucks of 300, by Miles
    for (const over of [0, 3, 6]) expect(given(over, 3)).toBeCloseTo(part, 9);
    expect(given(0, 30)).toBeCloseTo(0.01, 9);
    expect(given(3, 30)).toBeCloseTo(3 / 91, 9);
    expect(given(6, 30)).toBeCloseTo(part, 9);
  });
});

describe("a company's part of an airdrop: by Miles and by operating profit", () => {
  /** The airdrop's limit at the whole pot, so each company is given its part. */
  const WHOLE = { "token.airdrop.capShare": 1 };
  const { miles: wm, profit: wp } = BASE.token.airdrop.weights;
  /** Adds to what a company has earned: Miles, and an operating result over (or under) zero. */
  function earn(c: Company, miles: number, resultFd: number): void {
    c.milesTotal += miles;
    if (resultFd >= 0) c.operating.revenueFd += resultFd;
    else c.operating.costFd -= resultFd;
  }

  it("at the launch, a loss counts zero, and a brokerage's loss comes off its owner's carrier's profit before that", () => {
    const w = world(WHOLE);
    const [plain, losing, only] = [company(w, "Oak"), company(w, "Pine"), company(w, "Poplar")];
    const [c, b] = pair(w, "Rowan");
    earn(plain, 3_000, 60_000);
    earn(losing, 1_000, -40_000);
    earn(only, 0, -25_000);
    earn(c, 2_000, 50_000);
    earn(b, 1_000, -20_000);
    launchToken(w);
    const pot = BASE.token.airdrop.fd;
    // Miles 3,000 + 1,000 + 3,000; profit 60,000 + 0 + (50,000 − 20,000).
    expect(plain.airdrop!.totalFd).toBeCloseTo(pot * ((wm * 3) / 7 + (wp * 60) / 90), 4);
    expect(losing.airdrop!.totalFd).toBeCloseTo((pot * wm * 1) / 7, 4);
    expect(c.airdrop!.totalFd).toBeCloseTo(pot * ((wm * 3) / 7 + (wp * 30) / 90), 4);
    expect([only.airdrop, b.airdrop]).toEqual([null, null]);
  });

  it("in a later season, only what was earned since the last airdrop counts: that season's loss counts zero, and a brokerage's comes off its owner's carrier's profit before that", () => {
    const w = world(WHOLE);
    const [plain, losing] = [company(w, "Spruce"), company(w, "Willow")];
    const [c, b] = pair(w, "Yew");
    earn(plain, 5_000, 60_000);
    earn(losing, 3_000, 80_000);
    earn(c, 4_000, 20_000);
    earn(b, 1_000, 35_000);
    launchToken(w);
    expect([plain, losing, c, b].map((x) => x.seasonBase)).toEqual([[5_000, 60_000], [3_000, 80_000], [4_000, 20_000], [1_000, 35_000]].map(([miles, profit]) => ({ miles, profit })));
    const had = [plain, losing, c].map((x) => x.airdrop!.totalFd);
    earn(plain, 1_000, 10_000);
    earn(losing, 1_000, -15_000);
    earn(c, 1_500, 40_000);
    earn(b, 500, -10_000);
    seasonAirdrop(w);
    const pot = w.cfg.token.airdrop.laterSeasons[0]!;
    const got = [plain, losing, c].map((x, i) => x.airdrop!.totalFd - had[i]!);
    // The season's Miles 1,000 + 1,000 + 2,000; its profit 10,000 + 0 + (40,000 − 10,000).
    expect(got[0]).toBeCloseTo(pot * ((wm * 1) / 4 + (wp * 10) / 40), 4);
    expect(got[1]).toBeCloseTo((pot * wm * 1) / 4, 4);
    expect(got[2]).toBeCloseTo(pot * ((wm * 2) / 4 + (wp * 30) / 40), 4);
    expect(b.airdrop).toBeNull();
  });

  it("a company whose authority is revoked has none, at the launch or in a later season, and is not among the companies the limit counts", () => {
    const w = world({ [DROP]: 3 });
    const all = Array.from({ length: 10 }, (_, i) => company(w, `Authority ${i}`));
    const pot = BASE.token.airdrop.fd;
    for (const c of all) earn(c, 1_000, 10_000);
    all[9]!.authority.status = "revoked";
    expect(airdropMostFd(w)).toBeCloseTo((pot * 3) / 9, 4);
    launchToken(w);
    for (const c of all.slice(0, 9)) expect(c.airdrop!.totalFd).toBeCloseTo(pot / 9, 4);
    expect(all[9]!.airdrop).toBeNull();
    for (const c of all) earn(c, 1_000, 10_000);
    seasonAirdrop(w);
    for (const c of all.slice(0, 9)) expect(c.airdrop!.totalFd).toBeCloseTo((pot + w.cfg.token.airdrop.laterSeasons[0]!) / 9, 4);
    expect(all[9]!.airdrop).toBeNull();
  });
});

describe("all the keys set, played through the launch", () => {
  const LAUNCH = 14;
  const DAYS = 44;
  const cfg = applyLevers(gameRunWorld(), {
    ...SET,
    "freight.workingTrucks.enabled": true,
    "unlockLadder.enabled": false,
    "unlockLadder.beta.enabled": false,
    "token.betaYears": LAUNCH / LIVE.time.daysPerSeason,
    "token.launch.auction.trancheFd": 400_000,
    "token.exchange.sellLimitPer": "person",
    // Flat limits low enough that fleets pass them, and a short wait at the bridge: every limit is reached.
    "miles.dailyCapPerCompany": 400,
    "token.profitTaxAllowanceFd": 1_000,
    "token.exchange.dailySellShareOfPool": 0.002,
    "token.bridge.dailyOutflowShareOfPool": 0.05,
    "token.bridge.delayDays.start": 3,
    "token.bridge.delayDays.end": 2,
  });
  const at = buildNetwork(hubs, cfg);
  const text = (w: World): string => encodeWorld(w, botState(w));
  const named = (w: World, name: string): Company => w.companies.find((c) => c.name === name)!;

  /** A world of the game's companies with a person's carrier and brokerage in it. */
  function start(): World {
    const w = createWorld({ cfg, net: at, feeds: neutralFeeds, seed: 21 });
    populate(w, { freeOwnerOperators: 20, fleets: 6, brokers: 3 });
    const c = formCompany(w, { name: "Owner", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
    fund(w, c, 400_000);
    expect(applyAction(w, c.id, { type: "form_brokerage", name: "Owner Freight", capitalFd: 110_000 })).toEqual({ ok: true });
    for (const x of w.companies) x.usd.wallet = Math.max(x.usd.wallet, 500);
    return w;
  }
  /** What the person does at the start of a day, from the world alone, so a restored one does the same. */
  function orders(w: World): void {
    const day = dayOf(w.t, cfg);
    const owner = named(w, "Owner");
    if (day === 4) expect(applyAction(w, owner.id, { type: "bid_auction", usd: 500 })).toEqual({ ok: true });
    if (day > LAUNCH && day % 3 === 0) {
      for (const c of w.companies) {
        const fd = Math.floor(sellableFd(w, c) / 2);
        if (fd > 100) applyAction(w, c.id, { type: "sell_fd", fd });
      }
    }
  }
  function day(w: World): void {
    orders(w);
    for (let h = 0; h < 24; h++) stepHour(w, ruleBotHook);
  }

  it(`${DAYS} days: the ledger is at zero each day, every grant and sale is inside its limit and each limit is passed by a fleet where the flat one would have stopped it, one seed played twice is equal, and a world saved in the middle and restored plays on the same`, () => {
    const [a, b] = [start(), start()];
    let restored: World | null = null;
    const reached = { miles: 0, free: 0, sold: 0, drop: 0 };
    const had = new Map<number, number>();
    const listener = a.listener;
    a.listener = (e) => {
      listener?.(e);
      if (e.kind !== "delivered") return;
      const c = a.companies[e.companyId - 1]!;
      const got = c.milesTotal - (had.get(c.id) ?? 0);
      had.set(c.id, c.milesTotal);
      if (!(got > 0)) return;
      expect(c.milesByDay.amount).toBeLessThanOrEqual(milesDayLimit(a, c) + 1e-6);
      if (c.milesByDay.amount > 400) reached.miles++;
    };
    let most = 0;
    const post = a.ledger.post.bind(a.ledger);
    a.ledger.post = (...x) => {
      const fd = post(...x);
      most = Math.max(most, a.ledger.balance(EXCHANGE_ACCOUNT));
      const payer = /^tax:(\d+)$/.exec(String(x[4]))?.[1];
      if (payer && profitTaxFreeFd(a, a.companies[Number(payer) - 1]!) > 1_000) reached.free++;
      return fd;
    };
    for (let d = 0; d < DAYS; d++) {
      most = 0;
      // What each company may sell at tonight's midnight goes by the weights of the night before, which stand all day.
      const trucks = new Map(a.companies.map((c) => [c.id, workingTrucksOf(a, c)]));
      day(a);
      day(b);
      const now = text(a);
      expect(text(b) === now).toBe(true);
      if (restored) {
        day(restored);
        expect(text(restored) === now).toBe(true);
      }
      if (d === LAUNCH + 6) {
        const { w: r, extras } = decodeWorld(now, { cfg, net: at, feeds: a.feeds });
        restoreBotState(r, extras as BotState);
        restored = r;
      }
      a.ledger.assertBalanced();
      if (a.token.launchDay === null) continue;
      for (const c of a.companies) {
        if (c.soldFd.day === dayOf(a.t, cfg) && c.soldFd.fd > 0) {
          expect(c.soldFd.fd).toBeLessThanOrEqual(most * 0.01 + 0.02);
          if (c.soldFd.fd > most * 0.002 + 0.02) {
            reached.sold++;
            expect(trucks.get(c.id)! + trucks.get(partnerOf(a, c)?.id ?? 0)!).not.toBeLessThan(3);
          }
        }
        if (c.airdrop && c.airdrop.totalFd > cfg.token.airdrop.fd * 0.01 + 1) reached.drop++;
      }
    }
    expect(a.token.launchDay).toBe(LAUNCH);
    expect(restored).not.toBeNull();
    for (const [what, n] of Object.entries(reached)) expect([what, n > 0]).toEqual([what, true]);
  }, 600_000);
});

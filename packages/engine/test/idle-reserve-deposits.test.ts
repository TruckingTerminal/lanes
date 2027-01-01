import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, LIVE_LEVERS, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { populate, ruleBotHook } from "@lanes/agents";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import {
  addTruck, allDepositsFd, applyAction, attachTruck, checkSolvency, companyAccount, createWorld, dailyFollowTrucks, detachTruck, EXCHANGE_ACCOUNT, followCounted, followCountedByTrailer, formCompany, launchToken, leaseDepositFd,
  localCounts, noteHaul, payLeaseShare, reserveAccount, reserveFd, stepHour, sweepWorkingTrucks, weeklyReserve, weeklyToken, windUpFd, type Company, type Truck, type World,
} from "../src/index.js";
import { EVERY_CITY_OPEN, MAP_OPENS } from "./freight-ways.js";

/**
 * Four config keys, each at today's rule by default:
 * - idleAfterDays, of freight.followTrucks.opening and of freight.localFreight: how long a truck the freight counts for being
 *   in service alone goes on counting with no load in hand and none delivered (workingTrucks.ts serviceCount);
 * - token.profitTaxFromReserve: the part of the week's profit tax that cash lacks is paid from the Reserve (token.ts);
 * - insolvency.countAllDeposits: the weekly solvency check counts the deposit of every lease (solvency.ts windUpFd).
 */
const IDLE_NATION = "freight.followTrucks.opening.idleAfterDays";
const IDLE_CITY = "freight.localFreight.idleAfterDays";
const TAX = "token.profitTaxFromReserve";
const DEPOSITS = "insolvency.countAllDeposits";
const KEYS = [IDLE_NATION, IDLE_CITY, TAX, DEPOSITS];

const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);
const DAY = LIVE.time.gameMinutesPerDay;
/** The live levers with room for a fleet, no breakdowns and no company fees. */
const BASE = applyLevers(LIVE, {
  "company.maxTrucks": 100,
  "token.staking.enabled": false,
  "token.catalogue.enabled": false,
  "token.fees.enabled": false,
  "breakdowns.per1000MiNew": 0,
  "token.launch.auction.trancheFd": 150_000,
});

/** A config as one written before the keys: none of the four in it. */
function without(cfg: EconomyConfig): EconomyConfig {
  const out = structuredClone(cfg);
  for (const path of KEYS) {
    const keys = path.split(".");
    const last = keys.pop()!;
    const node = keys.reduce((x, k) => x[k] as Record<string, unknown>, out as unknown as Record<string, unknown>);
    expect(last in node).toBe(true);
    delete node[last];
  }
  return out;
}

const make = (cfg: EconomyConfig): World => createWorld({ cfg, net, feeds: neutralFeeds, seed: 11, keepLedgerEntries: true });
const world = (levers: Record<string, unknown> = {}): World => make(applyLevers(BASE, levers));
const company = (w: World, name: string, human = true): Company => formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, grant: false, human });
const van = (w: World, c: Company): Truck => addTruck(w, c, "owned", "workhorse", "van");
const cash = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));
function setCash(w: World, c: Company, fd: number): void {
  const d = Math.round((fd - cash(w, c)) * 100) / 100;
  if (d > 0) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), d, "test");
  else if (d < 0) w.ledger.post(w.t, companyAccount(c.id), "sink:fines", -d, "test");
}

describe("the keys", () => {
  it("are 0 and false in the base config, the live levers set none of them, and a config without them runs", () => {
    for (const cfg of [economyConfig, LIVE]) {
      expect([cfg.freight.followTrucks.opening!.idleAfterDays, cfg.freight.localFreight!.idleAfterDays, cfg.token.profitTaxFromReserve, cfg.insolvency.countAllDeposits]).toEqual([0, 0, false, false]);
    }
    expect(KEYS.filter((k) => k in LIVE_LEVERS)).toEqual([]);
    const old = without(LIVE);
    expect([old.freight.followTrucks.opening!.idleAfterDays, old.freight.localFreight!.idleAfterDays, old.token.profitTaxFromReserve, old.insolvency.countAllDeposits]).toEqual([undefined, undefined, undefined, undefined]);
  });
});

/** The two rules, each with its key and the way its freight is placed. */
const RULES = [
  ["freight.followTrucks", MAP_OPENS, IDLE_NATION],
  ["freight.localFreight", EVERY_CITY_OPEN, IDLE_CITY],
] as const;

describe.each(RULES)("%s: a truck counted for being in service alone", (_rule, way, key) => {
  /** One day: the trucks that deliver on it, then its end (step.ts endOfDay's order). Returns what the rule counted. */
  function day(w: World, d: number, hauled: Truck[] = []): number {
    w.t = d * DAY + DAY / 2;
    for (const t of hauled) noteHaul(w, t, w.cfg.freight.workingTrucks.barMiles);
    w.t = (d + 1) * DAY;
    sweepWorkingTrucks(w, d);
    dailyFollowTrucks(w, d);
    const n = w.freightFollow!.counted;
    expect(followCounted(w, d)).toBeCloseTo(n, 9);
    expect(followCountedByTrailer(w, d).van).toBeCloseTo(n, 9);
    return n;
  }
  const OPENING = 30;

  it("at 4, one that never hauls counts to its company's day 4 and not from day 5; one that hauls counts on every day", () => {
    const w = world({ ...way, [key]: 4 });
    const c = company(w, "Alder");
    const [, hauler] = [van(w, c), van(w, c)];
    const counts = Array.from({ length: 40 }, (_, d) => day(w, d, d % 3 === 0 ? [hauler] : []));
    expect(counts.slice(0, 4)).toEqual([2, 2, 2, 2]);
    expect(counts.slice(4)).toEqual(new Array(36).fill(1));
  });

  it("at 4, one that stops hauling counts for the day of its last delivery and the three after it", () => {
    const w = world({ ...way, [key]: 4 });
    const t = van(w, company(w, "Birch"));
    const counts = Array.from({ length: 20 }, (_, d) => day(w, d, d <= 10 ? [t] : []));
    expect(counts).toEqual([...new Array(14).fill(1), ...new Array(6).fill(0)]);
  });

  it("at 4, one with a load in hand counts, and a truck new to a company past its first days counts from its first load", () => {
    const w = world({ ...way, [key]: 4 });
    const c = company(w, "Cedar");
    const long = van(w, c);
    for (let d = 0; d < 6; d++) day(w, d);
    w.loads.set(901, { dest: 0 } as never);
    long.loadId = 901;
    expect(day(w, 6)).toBe(1);
    const fresh = van(w, c);
    expect(day(w, 7)).toBe(1);
    expect(day(w, 8, [fresh])).toBe(2);
  });

  it("at 4, a company formed later has its own first days", () => {
    const w = world({ ...way, [key]: 4 });
    van(w, company(w, "Dogwood"));
    for (let d = 0; d < 10; d++) day(w, d);
    w.t = 10 * DAY;
    const late = company(w, "Elm");
    van(w, late);
    expect(late.createdDay).toBe(10);
    expect(Array.from({ length: 6 }, (_, i) => day(w, 10 + i))).toEqual([1, 1, 1, 1, 0, 0]);
  });

  it("at 4, a delivery made for an earlier company does not count for the one that has the truck now, before the night's count or after it", () => {
    const w = world({ ...way, [key]: 4 });
    const [a, b] = [company(w, "Aspen"), company(w, "Beech")];
    const t = van(w, a);
    for (let d = 0; d < 9; d++) day(w, d);
    expect(day(w, 9, [t])).toBe(1); // delivered for Aspen today
    detachTruck(w, t);
    attachTruck(w, t, b.id);
    expect([followCounted(w, 9), followCountedByTrailer(w, 9).van]).toEqual([0, 0]);
    expect(day(w, 10)).toBe(0);
    expect(day(w, 11, [t])).toBe(1); // its first delivery for Beech
  });

  it("at 0, and in a config without the key, both count 1 through the opening and by their work after it", () => {
    for (const cfg of [applyLevers(BASE, way), without(applyLevers(BASE, way))]) {
      const w = make(cfg);
      const c = company(w, "Fir");
      const [, hauler] = [van(w, c), van(w, c)];
      const counts = Array.from({ length: 40 }, (_, d) => day(w, d, d % 3 === 0 ? [hauler] : []));
      const opening = counts.indexOf(1);
      // The nation's multiplier set at the end of day 29 is already the first after the opening; a city's opening runs 30 days' ends.
      expect(opening).toBe(way === MAP_OPENS ? OPENING - 1 : OPENING);
      expect(counts.slice(0, opening)).toEqual(new Array(opening).fill(2));
      expect(counts.slice(opening)).toEqual(new Array(40 - opening).fill(1));
    }
  });

  it("with freight.workingTrucks off no delivery is recorded, and the key changes nothing", () => {
    const w = world({ ...way, [key]: 4, "freight.workingTrucks.enabled": false });
    van(w, company(w, "Gum"));
    expect(Array.from({ length: 40 }, (_, d) => day(w, d))).toEqual(new Array(40).fill(1));
  });
});

describe("freight.localFreight.idleAfterDays", () => {
  it("moves neither the trucks based at a city nor the days of its opening", () => {
    const runs = [0, 4].map((n) => {
      const w = world({ ...EVERY_CITY_OPEN, [IDLE_CITY]: n });
      van(w, company(w, "Hazel"));
      for (let d = 0; d < 35; d++) {
        sweepWorkingTrucks(w, d);
        dailyFollowTrucks(w, d);
      }
      const s = w.localFreight!;
      return { first: s.first, last: s.last, based: localCounts(w, 34, s.first).based };
    });
    expect(runs[1]).toEqual(runs[0]);
  });
});

describe("token.profitTaxFromReserve", () => {
  /** The token launched, and a carrier whose week made `overFd` over the free part: a tax of that x the rate. The Reserve's week begins just before, as in step.ts. */
  function week(levers: Record<string, unknown>, cashFd: number, heldFd: number, overFd = 45_000) {
    const w = world(levers);
    const seed = company(w, "Seed");
    setCash(w, seed, 200_000);
    seed.milesTotal = 1_000;
    seed.usd.wallet = 1_000;
    expect(applyAction(w, seed.id, { type: "bid_auction", usd: 1_000 })).toEqual({ ok: true });
    launchToken(w);
    expect(w.ledger.balance(EXCHANGE_ACCOUNT)).toBeGreaterThan(0);
    const c = company(w, "Ivy");
    setCash(w, c, heldFd);
    if (heldFd > 0) expect(applyAction(w, c.id, { type: "reserve_deposit", fd: heldFd })).toEqual({ ok: true });
    setCash(w, c, cashFd);
    c.operating.revenueFd += w.cfg.token.profitTaxAllowanceFd + overFd;
    const due = overFd * w.token.profitTaxRate;
    weeklyReserve(w);
    expect(c.reserveLowFd ?? 0).toBe(heldFd);
    const from = w.ledger.entries.length;
    weeklyToken(w);
    w.ledger.assertBalanced();
    const paid = (acct: string) => w.ledger.entries.slice(from).filter((e) => e.ref === `tax:${c.id}` && e.from === acct);
    const sum = (es: { amount: number }[]) => Math.round(es.reduce((s, e) => s + e.amount, 0) * 100) / 100;
    const [byCash, byReserve] = [paid(companyAccount(c.id)), paid(reserveAccount(c.id))];
    /** What went to each of the tax's two sinks, in cents: burned, and back to the game's reserve. */
    const split = (es: { to: string; amount: number }[]) => ["sink:profit_tax_burn", "sink:profit_tax"].map((to) => es.reduce((s, e) => s + (e.to === to ? Math.round(e.amount * 100) : 0), 0));
    return { w, c, due, cash: sum(byCash), reserve: sum(byReserve), cashTo: split(byCash), reserveTo: split(byReserve) };
  }

  it("off, the tax is cut to the cash at hand and the Reserve is not read", () => {
    const x = week({}, 2_000, 50_000);
    expect(x.due).toBeGreaterThan(2_000);
    expect([x.cash, x.reserve]).toEqual([2_000, 0]);
    expect([cash(x.w, x.c), reserveFd(x.w, x.c.id)]).toEqual([0, 50_000]);
  });

  it("on, what the cash lacks is paid from the Reserve and the tax is paid whole", () => {
    const x = week({ [TAX]: true }, 2_000, 50_000);
    expect(x.cash).toBe(2_000);
    expect(x.cash + x.reserve).toBeCloseTo(x.due, 2);
    expect(cash(x.w, x.c)).toBe(0);
    expect(reserveFd(x.w, x.c.id)).toBeCloseTo(50_000 - (x.due - 2_000), 2);
  });

  it("on, the Reserve's low of the week falls with what the tax takes, and stays where the tax takes nothing", () => {
    for (const [cashFd, heldFd] of [[2_000, 50_000], [-500, 20_000.01], [2_000, 3_000]] as const) {
      const x = week({ [TAX]: true }, cashFd, heldFd);
      expect(x.reserve).toBeGreaterThan(0);
      expect(x.c.reserveLowFd).toBe(reserveFd(x.w, x.c.id));
      expect(x.c.reserveLowFd).toBeCloseTo(heldFd - x.reserve, 6);
    }
    expect(week({ [TAX]: true }, 40_000, 50_000).c.reserveLowFd).toBe(50_000);
    expect(week({}, 2_000, 50_000).c.reserveLowFd).toBe(50_000);
  });

  it("on, a company with too little in both pays what the two hold; one in the red pays from the Reserve alone", () => {
    const x = week({ [TAX]: true }, 2_000, 3_000.01);
    expect([x.cash, x.reserve]).toEqual([2_000, 3_000.01]);
    expect([cash(x.w, x.c), reserveFd(x.w, x.c.id)]).toEqual([0, 0]);
    const y = week({ [TAX]: true }, -500, 3_000);
    expect([y.cash, y.reserve]).toEqual([0, 3_000]);
    expect([cash(y.w, y.c), reserveFd(y.w, y.c.id)]).toEqual([-500, 0]);
  });

  it("on, a company whose cash covers the tax pays as with it off, and the Reserve is not touched", () => {
    const [on, off] = [true, false].map((v) => week({ [TAX]: v }, 40_000, 50_000));
    expect([on!.cashTo, on!.reserveTo]).toEqual([off!.cashTo, off!.reserveTo]);
    expect(on!.cash).toBeCloseTo(on!.due, 2);
    expect(reserveFd(on!.w, on!.c.id)).toBe(50_000);
  });

  it("on, the Reserve's part goes where the cash's does, by the same split, to the cent", () => {
    // In cents, [burned, back to the game's reserve]: a Reserve of 3,000.01 that the tax empties, and 4,666.67 of a larger one.
    for (const [share, emptied, part] of [
      [1, [300_001, 0], [466_667, 0]],
      [0.5, [150_001, 150_000], [233_334, 233_333]], // the odd cent is burned, and no cent more than the sum leaves
      [0, [0, 300_001], [0, 466_667]],
    ] as const) {
      const levers = { [TAX]: true, "token.circular.taxBurnShare": share };
      const x = week(levers, 2_000, 3_000.01);
      expect(x.cashTo).toEqual([200_000 * share, 200_000 * (1 - share)]);
      expect(x.reserveTo).toEqual(emptied);
      expect(reserveFd(x.w, x.c.id)).toBe(0);
      const y = week(levers, 1_000, 50_000, 5_666.67 / x.w.token.profitTaxRate);
      expect(y.cashTo).toEqual([100_000 * share, 100_000 * (1 - share)]);
      expect(y.reserveTo).toEqual(part);
      expect(reserveFd(y.w, y.c.id)).toBe(45_333.33);
    }
  });

  it("on, with the Reserve switched off, the tax is paid from cash alone", () => {
    const x = week({ [TAX]: true, "cashReserve.enabled": false }, 2_000, 0);
    expect([x.cash, x.reserve]).toEqual([2_000, 0]);
  });
});

describe("insolvency.countAllDeposits", () => {
  /** A carrier on the free path's lease with 600 FD of its deposit held, and with `extra` trucks leased beside its own. */
  function leases(w: World, extra: number, human = true): { c: Company; extraFd: number } {
    const c = formCompany(w, { name: "Juniper", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: true, human });
    const npc = w.trucksByCompany.get(c.id)!.find((t) => t.lease === "npc")!;
    payLeaseShare(w, npc, companyAccount(c.id), 2_000, "test:pay");
    expect(npc.depositFd).toBeCloseTo(600, 6);
    van(w, c);
    setCash(w, c, 200_000);
    for (let i = 0; i < extra; i++) expect(applyAction(w, c.id, { type: "lease_truck", trailer: "van" })).toEqual({ ok: true });
    const extraFd = w.trucksByCompany.get(c.id)!.reduce((s, t) => s + (t.lease === "lessor" ? t.depositFd : 0), 0);
    setCash(w, c, -3_000);
    return { c, extraFd };
  }
  /** Without the unlock ladder, whose layers open over a world's first days. */
  const ROOM = { "unlockLadder.enabled": false };

  it("off, the check counts the free path's lease alone; on, every lease's deposit", () => {
    for (const on of [false, true]) {
      const w = world({ ...ROOM, [DEPOSITS]: on });
      const { c, extraFd } = leases(w, 1);
      expect(extraFd).toBeGreaterThan(0);
      expect(allDepositsFd(w, c)).toBeCloseTo(600 + extraFd, 6);
      expect(leaseDepositFd(w, c)).toBeCloseTo(600, 6); // the one truck's figure is the same either way
      expect(windUpFd(w, c)).toBeCloseTo(-3_000 + 600 + (on ? extraFd : 0), 6);
      c.weeksInDebt = 1;
      checkSolvency(w);
      expect(c.weeksInDebt).toBe(on ? 0 : 2); // 2,400 in the red is over the 2,000 line; with both deposits it is not
      w.ledger.assertBalanced();
    }
  });

  it("a company with the free path's lease alone, and one with no lease, are counted the same either way", () => {
    for (const on of [false, true]) {
      const w = world({ ...ROOM, [DEPOSITS]: on });
      expect(windUpFd(w, leases(w, 0).c)).toBeCloseTo(-2_400, 6);
      const own = company(w, "Kauri");
      van(w, own);
      setCash(w, own, 5_000);
      expect(windUpFd(w, own)).toBe(5_000);
    }
  });

  it("where the check counts no deposit (the game's companies, or windUpSettlesFully off), it still counts none", () => {
    const w = world({ ...ROOM, [DEPOSITS]: true });
    expect(windUpFd(w, leases(w, 1, false).c)).toBe(-3_000);
    const x = world({ ...ROOM, [DEPOSITS]: true, "insolvency.windUpSettlesFully": false });
    expect(windUpFd(x, leases(x, 1).c)).toBe(-3_000);
  });
});

describe("sixty days played on the live levers, each key on alone", () => {
  /** Rule bots, and three people's carriers with an owned truck and two leased ones each. */
  function play(levers: Record<string, unknown>, onDay?: (w: World, d: number) => void): World {
    const w = createWorld({ cfg: applyLevers(LIVE, levers), net, feeds: neutralFeeds, seed: 21, keepLedgerEntries: true });
    populate(w, { freeOwnerOperators: 30, fleets: 3, brokers: 2 });
    for (let i = 0; i < 3; i++) {
      const c = company(w, `Person ${i}`);
      van(w, c);
      setCash(w, c, 150_000);
      for (let k = 0; k < 2; k++) expect(applyAction(w, c.id, { type: "lease_truck", trailer: "van" })).toEqual({ ok: true });
    }
    for (let d = 0; d < 60; d++) {
      for (let h = 0; h < 24; h++) stepHour(w, ruleBotHook);
      w.ledger.assertBalanced();
      onDay?.(w, d);
    }
    expect(w.metrics.days).toHaveLength(60);
    return w;
  }

  it("idleAfterDays at 4: the ledger is at zero every day, and the trucks counted are never more than those in service", () => {
    let fewer = 0;
    play({ [IDLE_CITY]: 4 }, (w) => {
      const s = w.localFreight!;
      const based = localCounts(w, s.day, s.first).based.reduce((a, b) => a + b, 0);
      const counted = s.counted.reduce((a, b) => a + b, 0);
      expect(counted).toBeLessThanOrEqual(based + 1e-9);
      if (s.day < 30 && counted < based - 1e-9) fewer++;
    });
    expect(fewer).toBeGreaterThan(0); // on some opening days an idle truck is left out
  }, 600_000);

  it("the country's idleAfterDays at 4, with the map opening city by city", () => {
    play({ ...MAP_OPENS, [IDLE_NATION]: 4 });
  }, 600_000);

  it("profitTaxFromReserve: the ledger is at zero every day, and with the token launched on day 14 no Reserve goes below zero", () => {
    play({ [TAX]: true });
    const w = play({ [TAX]: true, "token.betaYears": 14 / LIVE.time.daysPerSeason }, (v, d) => {
      for (const c of v.companies) expect(reserveFd(v, c.id)).toBeGreaterThanOrEqual(0);
      // The day before each week's end, most of every company's cash goes into its Reserve.
      if (d % 7 === 5) for (const c of v.companies) if (cash(v, c) > 1_000) applyAction(v, c.id, { type: "reserve_deposit", fd: Math.floor(cash(v, c) * 0.95) });
    });
    expect(w.token.launchDay).not.toBeNull();
    expect(w.ledger.entries.some((e) => e.ref.startsWith("tax:") && e.from.startsWith("co:cashreserve:"))).toBe(true);
  }, 600_000);

  it("countAllDeposits: the ledger is at zero every day", () => {
    let more = 0;
    play({ [DEPOSITS]: true }, (w) => {
      for (const c of w.companies) if (c.human && c.liquidatingSince === null && allDepositsFd(w, c) > leaseDepositFd(w, c)) more++;
    });
    expect(more).toBeGreaterThan(0); // the people's carriers hold extra leases while it runs
  }, 600_000);
});

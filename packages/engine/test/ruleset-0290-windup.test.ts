import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  applyAction,
  checkSolvency,
  companyAccount,
  createWorld,
  dailyReceivables,
  dayOf,
  formCompany,
  HOLDER_NPC_FACTOR,
  leaseValueFd,
  owedAccount,
  payCompany,
  payLeaseShare,
  restart,
  startLiquidation,
  stepHour,
  windUpFd,
  type Company,
  type GameEvent,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";

/**
 * The next ruleset's engine, part 4: what a wind-up settles (insolvency.windUpSettlesFully) and standing orders through a
 * wind-up (insolvency.blocksStandingOrders). For a person's company: the deposit its NPC lease holds counts in the wind-up
 * check (solvency.ts windUpFd); at the wind-up's start it is handed back into cash and the paper the company holds from the
 * world or from the same person's other company is settled now, both paying its debts, while paper another company owes it
 * keeps its due day (startLiquidation); at the restart the same kind of paper is settled, what other companies still owe
 * it goes to the NPC factor, what it held back is settled, the rest written off, and then the deposit starts again from
 * nothing (restart). A company being wound up sets no standing orders, and its own come back at the restart.
 */
const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);

const ON: EconomyConfig = {
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
};
const OFF = applyLevers(ON, { "insolvency.windUpSettlesFully": false, "insolvency.blocksStandingOrders": false });

const world = (cfg: EconomyConfig, seed = 7): World => createWorld({ cfg, net, feeds: neutralFeeds, seed });

/** A carrier at Dallas on the free path (an NPC lease whose deposit is held back from pay), a person's unless `human` is false. */
function company(w: World, name: string, human = true): Company {
  const c = formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: true, human });
  c.authority.since -= 400;
  return c;
}

const npcOf = (w: World, c: Company): Truck => w.trucksByCompany.get(c.id)!.find((t) => t.lease === "npc")!;
const cash = (w: World, c: Company) => w.ledger.balance(companyAccount(c.id));
const r2 = (fd: number) => Math.round(fd * 100) / 100;

/** Sets a company's cash to exactly `fd`: a grant up, a fine down (a debt to the world). */
function setCash(w: World, c: Company, fd: number): void {
  const d = r2(fd - cash(w, c));
  if (d > 0) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), d, "test");
  else if (d < 0) w.ledger.post(w.t, companyAccount(c.id), "sink:fines", -d, "test");
}

/** Freight pay of `fd` on the NPC lease: the pay in, then the lessor's share and the hold toward the deposit (trips.ts payLeaseShare). */
function earnOnLease(w: World, c: Company, fd: number): void {
  w.ledger.post(w.t, "faucet:npc_shipper", companyAccount(c.id), fd, "test:pay");
  payLeaseShare(w, npcOf(w, c), companyAccount(c.id), fd, "test:pay");
}

/** Paper an NPC shipper owes the company, due in 30 days: one held by the company, one sold to the NPC factor. */
function paper(w: World, c: Company, heldFd: number, soldFd: number): void {
  const dueDay = dayOf(w.t, w.cfg) + 30;
  w.receivables.push({ id: w.nextReceivableId++, payer: 0, faucet: "faucet:npc_shipper", payeeId: c.id, amountFd: heldFd, dueDay, holder: c.id });
  w.receivables.push({ id: w.nextReceivableId++, payer: 0, faucet: "faucet:npc_shipper", payeeId: c.id, amountFd: soldFd, dueDay, holder: HOLDER_NPC_FACTOR });
}

type Posting = { from: string; to: string; fd: number; ref: string };
function postings(w: World): Posting[] {
  const out: Posting[] = [];
  const post = w.ledger.post.bind(w.ledger);
  w.ledger.post = (t, from, to, fd, ref, mode) => {
    out.push({ from, to, fd: r2(fd), ref });
    return post(t, from, to, fd, ref, mode);
  };
  return out;
}

function events(w: World): GameEvent[] {
  const out: GameEvent[] = [];
  w.listener = (e) => out.push(e);
  return out;
}

/** The deposit a newcomer's NPC lease is owed in all (world.ts formCompany). */
const depositDue = (cfg: EconomyConfig, t: Truck) => cfg.freeEntry.leases.byValue.depositShare * leaseValueFd(cfg, t);

/**
 * A person's company with 600 of its deposit built (2,000 of pay at the hold's 30%), 1,200 of paper it holds and 900 it
 * sold, and cash at -8,000 from debts to the world, wound up.
 */
function broke(cfg: EconomyConfig) {
  const w = world(cfg);
  const c = company(w, "Broke");
  earnOnLease(w, c, 2_000);
  paper(w, c, 1_200, 900);
  setCash(w, c, -8_000);
  return { w, c };
}

describe("the switches", () => {
  it("are off in the base config and on in the live levers", () => {
    expect(economyConfig.insolvency.windUpSettlesFully).toBe(false);
    expect(economyConfig.insolvency.blocksStandingOrders).toBe(false);
    expect(LIVE.insolvency.windUpSettlesFully).toBe(true);
    expect(LIVE.insolvency.blocksStandingOrders).toBe(true);
  });
});

describe("the wind-up check (solvency.ts windUpFd)", () => {
  it("counts the NPC lease's deposit for a person's company with the switch on, and not for a bot or with the switch off", () => {
    for (const cfg of [ON, OFF]) {
      const w = world(cfg);
      const person = company(w, "Person");
      const bot = company(w, "Bot", false);
      for (const c of [person, bot]) {
        earnOnLease(w, c, 2_000);
        setCash(w, c, -2_300);
        expect(npcOf(w, c).depositFd).toBeCloseTo(600, 6);
      }
      expect(windUpFd(w, person)).toBeCloseTo(cfg === ON ? -1_700 : -2_300, 6);
      expect(windUpFd(w, bot)).toBeCloseTo(-2_300, 6);
    }
  });

  it("a person's company still trading that the check would count toward a wind-up with the switch off is not counted with it on", () => {
    const out = [ON, OFF].map((cfg) => {
      const w = world(cfg);
      const c = company(w, "Trading");
      earnOnLease(w, c, 2_000); // 600 of deposit
      setCash(w, c, -2_300); // 2,300 in the red, 1,700 with the deposit
      c.weeksInDebt = 3;
      checkSolvency(w);
      return { weeks: c.weeksInDebt, windingUp: c.liquidatingSince !== null, deposit: npcOf(w, c).depositFd };
    });
    expect(out[0]).toEqual({ weeks: 0, windingUp: false, deposit: out[0]!.deposit });
    expect(out[0]!.deposit).toBeCloseTo(600, 6);
    expect(out[1]!.weeks).toBe(4);
    expect(out[1]!.windingUp).toBe(true);
  });
});

describe("the wind-up's start (solvency.ts startLiquidation)", () => {
  it("hands the deposit back into cash and settles the paper it holds from the world now; paper sold to the factor stays the factor's", () => {
    const { w, c } = broke(ON);
    const npc = npcOf(w, c);
    const log = postings(w);
    const seen = events(w);
    startLiquidation(w, c);
    expect(log).toContainEqual({ from: "faucet:lease_deposit", to: companyAccount(c.id), fd: 600, ref: `deposit:${npc.id}` });
    expect(log).toContainEqual({ from: "faucet:npc_shipper", to: companyAccount(c.id), fd: 1_200, ref: "receivable:1" });
    expect(npc.depositFd).toBe(0);
    expect(npc.depositDueFd).toBe(0); // nothing more is held back toward it through the wind-up
    expect(w.receivables.map((r) => [r.id, r.holder])).toEqual([[2, HOLDER_NPC_FACTOR]]);
    expect(cash(w, c)).toBeCloseTo(-8_000 + 600 + 1_200, 6);
    expect(seen).toContainEqual({ kind: "windUpSettled", companyId: c.id, depositFd: 600, paperFd: 1_200 });
    expect(seen.findIndex((e) => e.kind === "windUpSettled")).toBeLessThan(seen.findIndex((e) => e.kind === "liquidated"));
  });

  it("with the switch off, the deposit stays with the truck and the paper waits for its due day", () => {
    const { w, c } = broke(OFF);
    const seen = events(w);
    startLiquidation(w, c);
    expect(npcOf(w, c).depositFd).toBeCloseTo(600, 6);
    expect(w.receivables.map((r) => r.id)).toEqual([1, 2]);
    expect(cash(w, c)).toBe(-8_000);
    expect(seen.some((e) => e.kind === "windUpSettled")).toBe(false);
  });

  it("a bot keeps its deposit and paper with the switch on", () => {
    const w = world(ON);
    const c = company(w, "Bot", false);
    earnOnLease(w, c, 2_000);
    paper(w, c, 1_200, 900);
    setCash(w, c, -8_000);
    startLiquidation(w, c);
    expect(npcOf(w, c).depositFd).toBeCloseTo(600, 6);
    expect(w.receivables).toHaveLength(2);
    restart(w, c);
    expect(npcOf(w, c).depositFd).toBeCloseTo(600, 6);
  });
});

describe("the restart (solvency.ts restart)", () => {
  it("settles what it held back, sinks the rest, then writes off the debt left, then starts the deposit again from nothing", () => {
    const { w, c } = broke(ON);
    const b = company(w, "Creditor");
    setCash(w, b, 0);
    setCash(w, c, 300);
    payCompany(w, c, b.id, 1_000, "test:bill"); // 300 paid, 700 held back
    setCash(w, c, -8_000);
    startLiquidation(w, c); // cash -8,000 + 600 + 1,200 = -6,200
    c.liquidatingSince! -= 14;
    const npc = npcOf(w, c);
    const log = postings(w);
    const seen = events(w);
    restart(w, c);
    expect(log).toEqual([
      { from: owedAccount(c.id), to: "sink:unpaid", fd: 700, ref: `unpaid:${c.id}` },
      { from: "faucet:bankruptcy_writeoff", to: companyAccount(c.id), fd: 6_200, ref: `writeoff:${c.id}` },
    ]);
    expect(cash(w, c)).toBe(0);
    expect(npc.depositFd).toBe(0);
    expect(npc.depositDueFd).toBeCloseTo(depositDue(ON, npc), 6);
    expect(seen).toContainEqual({ kind: "restarted", companyId: c.id, windUps: 1, waitedDays: 14, paperToFactorFd: 0 });
  });

  it("the write-off equals the debt left after the deposit, the paper and the release; what climbs back above the debt pays the creditor first", () => {
    const { w, c } = broke(ON);
    const b = company(w, "Creditor");
    setCash(w, b, 0);
    payCompany(w, c, b.id, 1_000, "test:bill"); // nothing held: all 1,000 held back, and charged to its cash
    setCash(w, c, -2_500);
    startLiquidation(w, c); // -2,500 + 600 + 1,200 = -700: 300 above the 1,000 held back, so the creditor is paid 300
    const log = postings(w);
    restart(w, c);
    expect(log).toEqual([
      { from: owedAccount(c.id), to: companyAccount(b.id), fd: 300, ref: "test:bill" },
      { from: owedAccount(c.id), to: "sink:unpaid", fd: 700, ref: `unpaid:${c.id}` },
      { from: "faucet:bankruptcy_writeoff", to: companyAccount(c.id), fd: 700, ref: `writeoff:${c.id}` },
    ]);
    expect(cash(w, b)).toBe(300);
    expect(cash(w, c)).toBe(0);
  });

  it("with the switch on the write-off is smaller by exactly the deposit and the paper; the deposit then builds again as a newcomer's; the ledger stays balanced", () => {
    const run = (cfg: EconomyConfig) => {
      const { w, c } = broke(cfg);
      const log = postings(w);
      startLiquidation(w, c);
      restart(w, c);
      const writeoff = log.filter((p) => p.from === "faucet:bankruptcy_writeoff").reduce((s, p) => s + p.fd, 0);
      w.ledger.assertBalanced();
      return { w, c, writeoff };
    };
    const on = run(ON);
    const off = run(OFF);
    expect(r2(off.writeoff - on.writeoff)).toBe(600 + 1_200);
    expect(off.writeoff).toBe(8_000);
    // Off, the deposit stays and the paper is still open; on, the deposit reads zero and is owed again in full.
    expect(npcOf(off.w, off.c).depositFd).toBeCloseTo(600, 6);
    expect(off.w.receivables).toHaveLength(2);
    const npc = npcOf(on.w, on.c);
    expect(npc.depositFd).toBe(0);
    expect(windUpFd(on.w, on.c)).toBe(0);
    // A newcomer formed now, and the restarted company, earn the same pay: the same deposit is held back.
    const fresh = company(on.w, "Newcomer");
    expect(npc.depositDueFd).toBeCloseTo(npcOf(on.w, fresh).depositDueFd, 6);
    earnOnLease(on.w, on.c, 1_000);
    earnOnLease(on.w, fresh, 1_000);
    expect(npc.depositFd).toBeCloseTo(300, 6);
    expect(npc.depositFd).toBeCloseTo(npcOf(on.w, fresh).depositFd, 6);
    on.w.ledger.assertBalanced();
  });

  it("a company whose NPC lease was replaced comes back on a new one owing the newcomer's deposit", () => {
    const w = world(ON);
    const c = formCompany(w, { name: "Owner", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
    setCash(w, c, -3_000);
    startLiquidation(w, c);
    restart(w, c);
    const npc = npcOf(w, c);
    expect(npc.depositFd).toBe(0);
    expect(npc.depositDueFd).toBeCloseTo(depositDue(ON, npc), 6);
  });
});

describe("paper owed by another company (the payer keeps its due day)", () => {
  /** A person's company holding paper from the world (1,200), from the same person's brokerage (500) and from another person's brokerage (800). */
  function three() {
    const w = world(ON);
    const c = company(w, "Broke");
    const own = formCompany(w, { name: "Own desk", role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
    const other = formCompany(w, { name: "Other desk", role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
    own.partnerId = c.id;
    c.partnerId = own.id;
    setCash(w, own, 5_000);
    setCash(w, other, 5_000);
    const dueDay = dayOf(w.t, w.cfg) + 30;
    const push = (payer: number, amountFd: number) => {
      const id = w.nextReceivableId++;
      w.receivables.push({ id, payer, ...(payer === 0 ? { faucet: "faucet:npc_shipper" } : {}), payeeId: c.id, amountFd, dueDay, holder: c.id });
      return id;
    };
    const ids = { world: push(0, 1_200), own: push(own.id, 500), other: push(other.id, 800) };
    setCash(w, c, -8_000);
    return { w, c, own, other, ids, dueDay };
  }
  const snapshot = (w: World, o: Company) => JSON.stringify({ cash: cash(w, o), o, accounts: [...w.ledger.accounts()].filter(([k]) => k.endsWith(`:${o.id}`)) });

  it("at the start the world's and the same person's paper are settled; another company's stays open with its due day, its payer untouched", () => {
    const { w, c, other, ids, dueDay } = three();
    const before = snapshot(w, other);
    const seen = events(w);
    startLiquidation(w, c);
    expect(cash(w, c)).toBeCloseTo(-8_000 + 1_200 + 500, 6);
    expect(w.receivables).toEqual([{ id: ids.other, payer: other.id, payeeId: c.id, amountFd: 800, dueDay, holder: c.id }]);
    expect(snapshot(w, other)).toBe(before);
    expect(seen).toContainEqual({ kind: "windUpSettled", companyId: c.id, depositFd: 0, paperFd: 1_700 });
  });

  it("that paper falling due during the wind-up pays the company as always", () => {
    const { w, c, other, ids, dueDay } = three();
    startLiquidation(w, c);
    const log = postings(w);
    const was = cash(w, c);
    w.receivables[0]!.dueDay = dayOf(w.t, w.cfg); // its due day comes
    expect(dueDay).toBeGreaterThan(dayOf(w.t, w.cfg));
    dailyReceivables(w);
    expect(log).toContainEqual({ from: companyAccount(other.id), to: companyAccount(c.id), fd: 800, ref: `receivable:${ids.other}` });
    expect(cash(w, c)).toBeCloseTo(was + 800, 6);
    expect(w.receivables).toEqual([]);
  });

  it("at the restart what is still open goes to the NPC factor: the payer pays sink:unpaid at its due day, and the company is paid nothing for it", () => {
    const { w, c, other, ids, dueDay } = three();
    startLiquidation(w, c);
    const payerBefore = snapshot(w, other);
    const log = postings(w);
    const seen = events(w);
    restart(w, c);
    expect(snapshot(w, other)).toBe(payerBefore);
    expect(w.receivables).toEqual([{ id: ids.other, payer: other.id, payeeId: c.id, amountFd: 800, dueDay, holder: HOLDER_NPC_FACTOR, noAdvance: true }]);
    expect(log.filter((p) => p.ref === `receivable:${ids.other}`)).toEqual([]);
    expect(log.find((p) => p.from === "faucet:bankruptcy_writeoff")!.fd).toBe(8_000 - 1_700);
    expect(seen).toContainEqual({ kind: "restarted", companyId: c.id, windUps: 1, waitedDays: 0, paperToFactorFd: 800 });
    const was = cash(w, c);
    w.receivables[0]!.dueDay = dayOf(w.t, w.cfg);
    dailyReceivables(w);
    expect(log.filter((p) => p.ref === `receivable:${ids.other}`)).toEqual([{ from: companyAccount(other.id), to: "sink:unpaid", fd: 800, ref: `receivable:${ids.other}` }]);
    expect(cash(w, c)).toBe(was);
    expect(cash(w, other)).toBeCloseTo(5_000 - 800, 6);
    w.ledger.assertBalanced();
  });

  it("paper from the world raised during the wind-up is settled at the restart, and the write-off is smaller by it", () => {
    const writeoff = (raise: boolean) => {
      const { w, c } = broke(ON);
      startLiquidation(w, c);
      if (raise) w.receivables.push({ id: w.nextReceivableId++, payer: 0, faucet: "faucet:npc_shipper", payeeId: c.id, amountFd: 450, dueDay: dayOf(w.t, w.cfg) + 30, holder: c.id });
      const log = postings(w);
      restart(w, c);
      expect(w.receivables.filter((r) => r.holder === c.id)).toEqual([]);
      w.ledger.assertBalanced();
      return log.find((p) => p.from === "faucet:bankruptcy_writeoff")!.fd;
    };
    expect(r2(writeoff(false) - writeoff(true))).toBe(450);
  });

  it("with the switch off, or for a bot, the paper stays with the company through the restart", () => {
    for (const [cfg, human] of [[OFF, true], [ON, false]] as const) {
      const w = world(cfg);
      const c = company(w, "Company", human);
      const other = formCompany(w, { name: "Other desk", role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
      w.receivables.push({ id: w.nextReceivableId++, payer: other.id, payeeId: c.id, amountFd: 800, dueDay: dayOf(w.t, w.cfg) + 30, holder: c.id });
      paper(w, c, 1_200, 900);
      startLiquidation(w, c);
      restart(w, c);
      expect(w.receivables.map((r) => r.holder)).toEqual([c.id, c.id, HOLDER_NPC_FACTOR]);
    }
  });
});

describe("standing orders through a wind-up (insolvency.blocksStandingOrders)", () => {
  const A: StandingOrder[] = [{ kind: "bid", maxDeadheadMi: 300, price: { mode: "breakEvenPlus", pct: 0.1 } }];
  const B: StandingOrder[] = [{ kind: "bid", maxDeadheadMi: 150, price: { mode: "breakEvenPlus", pct: 0.2 } }];

  it("a person's company being wound up cannot set them, and its own come back at the restart", () => {
    const w = world(ON);
    const c = company(w, "Person");
    expect(applyAction(w, c.id, { type: "set_standing_orders", orders: A })).toEqual({ ok: true });
    const before = structuredClone(c.orders);
    startLiquidation(w, c);
    expect(c.orders).toEqual([]);
    expect(applyAction(w, c.id, { type: "set_standing_orders", orders: B })).toEqual({ ok: false, reason: "the company is being liquidated" });
    expect(c.orders).toEqual([]);
    restart(w, c);
    expect(c.orders).toEqual(before);
    expect(applyAction(w, c.id, { type: "set_standing_orders", orders: B })).toEqual({ ok: true });
  });

  it("with the switch off, or for a bot, the action is taken as before", () => {
    for (const [cfg, human] of [[OFF, true], [ON, false]] as const) {
      const w = world(cfg);
      const c = company(w, "Company", human);
      startLiquidation(w, c);
      expect(applyAction(w, c.id, { type: "set_standing_orders", orders: B })).toEqual({ ok: true });
      expect(c.orders).toHaveLength(1);
    }
  });
});

describe("the bots' world does not move", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
  function botsWorld(cfg: EconomyConfig): string {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_214 });
    populate(w, { freeOwnerOperators: 16, fleets: 3, brokers: 3 });
    for (let h = 0; h < 10 * 24; h++) stepHour(w, ruleBotHook);
    const books = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating, c.orders, c.suspendedOrders, c.weeksInDebt, c.liquidatingSince]);
    return sha(JSON.stringify({ t: w.t, next: w.nextLoadId, books, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, staff: w.staff, rng: w.rng, receivables: w.receivables, accounts: [...w.ledger.accounts()] }));
  }

  it("a bots-only world on the live levers steps ten days the same with both switches on and off", () => {
    expect(botsWorld(LIVE)).toBe(botsWorld(applyLevers(LIVE, { "insolvency.windUpSettlesFully": false, "insolvency.blocksStandingOrders": false })));
  }, 300_000);
});

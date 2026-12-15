import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  applyAction,
  bill,
  billPlayerLeases,
  billService,
  companyAccount,
  createWorld,
  decodeWorld,
  emptyStock,
  encodeWorld,
  formCompany,
  giveUp,
  owedAccount,
  parkForTheNight,
  payCompany,
  payFuelWith,
  releaseOwed,
  reserveAccount,
  restart,
  roadService,
  settleDoubleBroker,
  settleReceivable,
  settleRetired,
  startJob,
  stepHour,
  type Business,
  type Company,
  type GameEvent,
  type Load,
  type Truck,
  type World,
} from "../src/index.js";
import { placeLegMiles, seatDriver } from "../src/world.js";

/**
 * The next ruleset's engine, part 2: what one company cannot pay another is held back for its creditor
 * (insolvency.paysFromHoldings; solvency.ts payCompany, releaseOwed, settleOwed). Between two companies, either of them a
 * person's, the payer pays what it holds (cash and the Reserve) up to the bill; the rest is charged to it and held back in
 * co:owed:<payer id>, paid to the creditors oldest bill first each week as the payer climbs back above zero, and at a
 * restart or a retirement paid as far as it can be and the rest sent to sink:unpaid before the write-off.
 */
const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);
const DAL = net.hubs.findIndex((h) => h.id === "DAL");
const HOU = net.hubs.findIndex((h) => h.id === "HOU");

// The live levers (the switch on), no breakdowns, the unlock ladder off, and a lease's hold checks off
// (assets.playerLeases.cashBacked, ruleset-0290-leases), so a hand-back short of the term reaches the payment.
const ON: EconomyConfig = applyLevers(
  {
    ...LIVE,
    breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
    unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
  },
  { "assets.playerLeases.cashBacked": false },
);
const OFF = applyLevers(ON, { "insolvency.paysFromHoldings": false });

const world = (cfg: EconomyConfig, seed = 7): World => createWorld({ cfg, net, feeds: neutralFeeds, seed });

/** A company at Dallas, a person's unless `human` is false. */
function company(w: World, name: string, human = true, role: "carrier" | "broker" = "carrier"): Company {
  const c = formCompany(w, { name, role, homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human });
  c.authority.since -= 400;
  return c;
}

const cash = (w: World, c: Company) => w.ledger.balance(companyAccount(c.id));
const heldBack = (w: World, c: Company) => w.ledger.balance(owedAccount(c.id));

/** Sets a company's cash to exactly `fd`: a grant up, a fine down. */
function setCash(w: World, c: Company, fd: number): void {
  const d = Math.round((fd - cash(w, c)) * 100) / 100;
  if (d > 0) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), d, "test");
  else if (d < 0) w.ledger.post(w.t, companyAccount(c.id), "sink:fines", -d, "test");
}

/** FD earned from outside the game (a grant), as freight pay would come. */
const earn = (w: World, c: Company, fd: number) => w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), fd, "test");

type Posting = { from: string; to: string; fd: number; ref: string };
/** Every posting from now on, in order. */
function postings(w: World): Posting[] {
  const out: Posting[] = [];
  const post = w.ledger.post.bind(w.ledger);
  w.ledger.post = (t, from, to, fd, ref, mode) => {
    out.push({ from, to, fd: Math.round(fd * 100) / 100, ref });
    return post(t, from, to, fd, ref, mode);
  };
  return out;
}

function events(w: World): GameEvent[] {
  const out: GameEvent[] = [];
  w.listener = (e) => out.push(e);
  return out;
}

function business(w: World, owner: Company, kind: "shop" | "fuelStation" | "truckStop", hub: number, site = 0): Business {
  const b: Business = { id: w.businesses.length + 1, kind, ownerId: owner.id, hub, site, boughtDay: 0, bondFd: 0, markup: kind === "fuelStation" ? 0 : 1, parkingFd: kind === "truckStop" ? 40 : 0, netFd: 0, purchaseFd: 0, stock: emptyStock(), soldMonth: 0, soldLastMonth: 0 };
  w.businesses.push(b);
  if (site) w.sites[site - 1]!.businessId = b.id;
  return b;
}

/** An owned van at Dallas with its owner at the wheel. */
function truckOf(w: World, c: Company): Truck {
  const t = addTruck(w, c, "owned", "workhorse", "van");
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, t);
  t.place = t.targetPlace = PLACE_OF_HUB[DAL]!;
  t.hub = t.targetHub = DAL;
  t.shiftDrivenMin = 60; // a duty day that drove, so its night is a stop of its own (sites.ts parkForTheNight)
  return t;
}

describe("the switch", () => {
  it("is off in the base config and on in the live levers", () => {
    expect(economyConfig.insolvency.paysFromHoldings).toBe(false);
    expect(LIVE.insolvency.paysFromHoldings).toBe(true);
  });
});

describe("payCompany between two persons' companies", () => {
  it("a payer holding 300 against a 1,000 bill pays 300 and holds back 700, and its cash reads -700", () => {
    const w = world(ON);
    const a = company(w, "Payer");
    const b = company(w, "Payee");
    setCash(w, a, 300);
    setCash(w, b, 0);
    const seen = events(w);
    const log = postings(w);
    expect(payCompany(w, a, b.id, 1_000, "test:bill")).toBe(300);
    expect(cash(w, a)).toBe(-700);
    expect(cash(w, b)).toBe(300);
    expect(heldBack(w, a)).toBe(700);
    expect(a.owedTo).toEqual([{ to: b.id, fd: 700, ref: "test:bill", day: 0 }]);
    expect(log).toEqual([
      { from: companyAccount(a.id), to: companyAccount(b.id), fd: 300, ref: "test:bill" },
      { from: companyAccount(a.id), to: owedAccount(a.id), fd: 700, ref: "test:bill" },
    ]);
    const ev = { kind: "heldBack", payerId: a.id, payeeId: b.id, billFd: 1_000, paidFd: 300, heldFd: 700, ref: "test:bill" };
    expect(seen).toEqual([
      { ...ev, companyId: a.id },
      { ...ev, companyId: b.id },
    ]);
  });

  it("after it earns 500 (cash -200) the weekly release pays 500, and at 0 or above the last 200", () => {
    const w = world(ON);
    const a = company(w, "Payer");
    const b = company(w, "Payee");
    setCash(w, a, 300);
    setCash(w, b, 0);
    payCompany(w, a, b.id, 1_000, "test:bill");
    const seen = events(w);
    releaseOwed(w); // nothing climbed back yet
    expect(cash(w, b)).toBe(300);
    earn(w, a, 500);
    expect(cash(w, a)).toBe(-200);
    releaseOwed(w);
    expect(cash(w, b)).toBe(800);
    expect(cash(w, a)).toBe(-200); // the payer's cash already carried the whole bill
    expect(heldBack(w, a)).toBe(200);
    expect(a.owedTo).toEqual([{ to: b.id, fd: 200, ref: "test:bill", day: 0 }]);
    earn(w, a, 200);
    releaseOwed(w);
    expect(cash(w, b)).toBe(1_000);
    expect(cash(w, a)).toBe(0);
    expect(heldBack(w, a)).toBe(0);
    expect(a.owedTo).toBeUndefined();
    expect(seen).toEqual([
      { kind: "owedPaid", companyId: b.id, payerId: a.id, paidFd: 500, ref: "test:bill" },
      { kind: "owedPaid", companyId: b.id, payerId: a.id, paidFd: 200, ref: "test:bill" },
    ]);
  });

  it("counts the Reserve as held, at the payment and at the release", () => {
    const w = world(ON);
    const a = company(w, "Payer");
    const b = company(w, "Payee");
    setCash(w, a, 100);
    w.ledger.post(w.t, "faucet:starting_grant", reserveAccount(a.id), 400, "test");
    setCash(w, b, 0);
    expect(payCompany(w, a, b.id, 1_000, "test:bill")).toBe(500);
    expect(cash(w, a)).toBe(-900);
    expect(heldBack(w, a)).toBe(500);
    releaseOwed(w); // held back 500, plus cash -900 and the Reserve 400: 0
    expect(cash(w, b)).toBe(500);
    earn(w, a, 300); // 500 - 600 + 400 = 300
    releaseOwed(w);
    expect(cash(w, b)).toBe(800);
    expect(heldBack(w, a)).toBe(200);
  });

  it("pays the creditors oldest bill first", () => {
    const w = world(ON);
    const a = company(w, "Payer");
    const b = company(w, "First");
    const c = company(w, "Second");
    setCash(w, a, 0);
    setCash(w, b, 0);
    setCash(w, c, 0);
    payCompany(w, a, b.id, 400, "test:first");
    w.t += w.cfg.time.gameMinutesPerDay;
    payCompany(w, a, c.id, 600, "test:second");
    expect(a.owedTo!.map((e) => [e.to, e.fd, e.day])).toEqual([
      [b.id, 400, 0],
      [c.id, 600, 1],
    ]);
    earn(w, a, 700);
    releaseOwed(w);
    expect(cash(w, b)).toBe(400);
    expect(cash(w, c)).toBe(300);
    expect(a.owedTo).toEqual([{ to: c.id, fd: 300, ref: "test:second", day: 1 }]);
  });

  it("pays in full when the payer holds the bill, as with the switch off", () => {
    const w = world(ON);
    const a = company(w, "Payer");
    const b = company(w, "Payee");
    setCash(w, a, 1_000);
    const log = postings(w);
    expect(payCompany(w, a, b.id, 1_000, "test:bill")).toBe(1_000);
    expect(log).toEqual([{ from: companyAccount(a.id), to: companyAccount(b.id), fd: 1_000, ref: "test:bill" }]);
    expect(a.owedTo).toBeUndefined();
  });

  it("runs in the weekly step before the wind-up check", () => {
    const w = world(ON);
    const a = company(w, "Payer");
    const b = company(w, "Payee");
    setCash(w, a, 0);
    payCompany(w, a, b.id, 1_000, "test:bill");
    earn(w, a, 5_000);
    const before = cash(w, b);
    for (let h = 0; h < 7 * 24 && a.owedTo; h++) stepHour(w);
    expect(a.owedTo).toBeUndefined();
    expect(cash(w, b) - before).toBeCloseTo(1_000, 6);
    expect(heldBack(w, a)).toBe(0);
  });
});

describe("with the switch off, or between two bots", () => {
  it("off: a payer in the red pays the bill in full and holds nothing back", () => {
    const w = world(OFF);
    const a = company(w, "Payer");
    const b = company(w, "Payee");
    setCash(w, a, 300);
    const log = postings(w);
    const seen = events(w);
    expect(payCompany(w, a, b.id, 1_000, "test:bill")).toBe(1_000);
    expect(log).toEqual([{ from: companyAccount(a.id), to: companyAccount(b.id), fd: 1_000, ref: "test:bill" }]);
    expect(cash(w, a)).toBe(-700);
    expect(a.owedTo).toBeUndefined();
    expect(seen).toEqual([]);
  });

  it("on, in a mixed world: a payment between two bots is unchanged; a bot paying a person's company follows the rule", () => {
    const w = world(ON);
    company(w, "Person");
    const x = company(w, "Bot one", false);
    const y = company(w, "Bot two", false);
    const p = company(w, "Person two");
    setCash(w, x, 300);
    const log = postings(w);
    expect(payCompany(w, x, y.id, 1_000, "test:bots")).toBe(1_000);
    expect(log).toEqual([{ from: companyAccount(x.id), to: companyAccount(y.id), fd: 1_000, ref: "test:bots" }]);
    expect(x.owedTo).toBeUndefined();
    setCash(w, x, 300);
    expect(payCompany(w, x, p.id, 1_000, "test:person")).toBe(300);
    expect(x.owedTo).toEqual([{ to: p.id, fd: 700, ref: "test:person", day: 0 }]);
  });
});

describe("a payer wound up", () => {
  /** A payer that held back 700 for its payee and is being wound up. */
  function wound(cfg = ON) {
    const w = world(cfg);
    const a = company(w, "Payer");
    const b = company(w, "Payee");
    setCash(w, a, 300);
    setCash(w, b, 0);
    payCompany(w, a, b.id, 1_000, "test:bill");
    a.liquidatingSince = 0;
    return { w, a, b };
  }

  it("at the restart the 700 goes to sink:unpaid before the write-off, the write-off is the negative balance left, and nothing is released afterwards", () => {
    const { w, a, b } = wound();
    const log = postings(w);
    const seen = events(w);
    restart(w, a);
    expect(log).toEqual([
      { from: owedAccount(a.id), to: "sink:unpaid", fd: 700, ref: `unpaid:${a.id}` },
      { from: "faucet:bankruptcy_writeoff", to: companyAccount(a.id), fd: 700, ref: `writeoff:${a.id}` },
    ]);
    expect(seen.filter((e) => e.kind !== "restarted")).toEqual([{ kind: "owedLost", companyId: b.id, payerId: a.id, lostFd: 700 }]); // the restart's own notice: ruleset-0290-windup
    expect(a.owedTo).toBeUndefined();
    expect(heldBack(w, a)).toBe(0);
    expect(cash(w, a)).toBe(0);
    earn(w, a, 5_000);
    releaseOwed(w);
    expect(cash(w, b)).toBe(300);
    expect(log.filter((p) => p.from === owedAccount(a.id))).toHaveLength(1);
  });

  it("its creditors are paid first from what it holds at the restart, the fire sale's proceeds included", () => {
    const { w, a, b } = wound();
    earn(w, a, 400); // cash -300: 400 of the 700 can be paid
    const log = postings(w);
    restart(w, a);
    expect(log).toEqual([
      { from: owedAccount(a.id), to: companyAccount(b.id), fd: 400, ref: "test:bill" },
      { from: owedAccount(a.id), to: "sink:unpaid", fd: 300, ref: `unpaid:${a.id}` },
      { from: "faucet:bankruptcy_writeoff", to: companyAccount(a.id), fd: 300, ref: `writeoff:${a.id}` },
    ]);
    expect(cash(w, b)).toBe(700);
  });

  it("a retired company settles the same way, before its write-off", () => {
    const { w, a, b } = wound();
    a.liquidatingSince = null;
    const log = postings(w);
    settleRetired(w, a);
    const unpaid = log.findIndex((p) => p.to === "sink:unpaid");
    const writeoff = log.findIndex((p) => p.from === "faucet:bankruptcy_writeoff");
    expect(log[unpaid]).toEqual({ from: owedAccount(a.id), to: "sink:unpaid", fd: 700, ref: `unpaid:${a.id}` });
    expect(writeoff).toBeGreaterThan(unpaid);
    expect(log[writeoff]!.fd).toBe(700);
    expect(a.owedTo).toBeUndefined();
    expect(cash(w, b)).toBe(300);
  });

  it("a company that restarts loses what other companies still hold back for it", () => {
    const { w, a, b } = wound();
    a.liquidatingSince = null;
    b.liquidatingSince = 0;
    const log = postings(w);
    const seen = events(w);
    restart(w, b);
    expect(log).toEqual([{ from: owedAccount(a.id), to: "sink:unpaid", fd: 700, ref: `unpaid:${a.id}` }]);
    expect(seen.filter((e) => e.kind !== "restarted")).toEqual([{ kind: "owedForfeited", companyId: b.id, payerId: a.id, lostFd: 700 }]); // the restart's own notice: ruleset-0290-windup
    expect(a.owedTo).toBeUndefined();
    expect(cash(w, a)).toBe(-700); // the payer still owes it, now to no one
    earn(w, a, 5_000);
    releaseOwed(w);
    expect(cash(w, b)).toBe(300);
  });
});

describe("the supply figure the emission reads", () => {
  it("is the same before and after a payment that holds part back, after its release, and across the restart that sinks the rest", () => {
    const w = world(ON);
    const a = company(w, "Payer");
    const b = company(w, "Payee");
    setCash(w, a, 300);
    setCash(w, b, 0);
    let supply = w.ledger.supply();
    payCompany(w, a, b.id, 1_000, "test:bill");
    expect(w.ledger.supply()).toBe(supply);
    earn(w, a, 200);
    supply = w.ledger.supply();
    releaseOwed(w);
    expect(cash(w, b)).toBe(500);
    expect(w.ledger.supply()).toBe(supply);
    // The restart: the 500 still held back goes to sink:unpaid and the write-off returns the same 500 to the payer.
    a.liquidatingSince = 0;
    const sinks = w.ledger.sinkCents;
    restart(w, a);
    expect(w.ledger.totals.get("sink:unpaid")).toBe(500 * 100);
    expect(w.ledger.sinkCents - sinks).toBe(500 * 100);
    expect(w.ledger.supply()).toBe(supply);
    w.ledger.assertBalanced();
  });
});

describe("the payment points", () => {
  /** Payer (a person's carrier) 100 FD short of nothing, payee at 0; runs `pay` and returns the payee's gain and the held list. */
  function both(pay: (w: World, a: Company, b: Company) => void, setup?: (w: World, a: Company, b: Company) => void) {
    const out = [ON, OFF].map((cfg) => {
      const w = world(cfg);
      const a = company(w, "Payer");
      const b = company(w, "Payee");
      setup?.(w, a, b);
      setCash(w, a, 100);
      setCash(w, b, 0);
      pay(w, a, b);
      return { got: cash(w, b), owed: a.owedTo, held: heldBack(w, a), w, a, b };
    });
    return { on: out[0]!, off: out[1]! };
  }

  it("a week's rent and the rest of a term (playerLeases.ts), the lessor's fee on what it is paid", () => {
    const setup = (w: World, a: Company, b: Company) => {
      setCash(w, a, 50_000);
      const t = addTruck(w, b, "owned", "workhorse", "van");
      addTruck(w, b, "owned", "workhorse", "van");
      expect(applyAction(w, b.id, { type: "offer_lease", truckId: t.id, weeklyFd: 500, minWeeks: 4 }).ok).toBe(true);
      expect(applyAction(w, a.id, { type: "take_lease", offerId: w.leaseOffers[0]!.id }).ok).toBe(true);
    };
    const week = both((w) => billPlayerLeases(w), setup);
    const share = ON.token.settlementFee.share;
    expect(week.off.got).toBeCloseTo(500 * (1 - share), 6);
    expect(week.off.owed).toBeUndefined();
    expect(week.on.got).toBeCloseTo(100 * (1 - share), 6);
    expect(week.on.owed!.map((e) => [e.fd, e.ref.startsWith("lease:week:"), e.count])).toEqual([[400, true, { fee: true }]]);
    // Released, the rest pays its fee then.
    earn(week.on.w, week.on.a, 10_000);
    releaseOwed(week.on.w);
    expect(cash(week.on.w, week.on.b)).toBeCloseTo(500 * (1 - share), 6);
    const term = both((w, a) => {
      const t = w.trucks.find((x) => x.companyId === a.id)!;
      expect(applyAction(w, a.id, { type: "return_lease", truckId: t.id }).ok).toBe(true);
    }, setup);
    expect(term.off.got).toBeCloseTo(4 * 500, 6);
    expect(term.on.got).toBeCloseTo(100, 6);
    expect(term.on.held).toBe(1_900);
  });

  it("a night at another company's truck stop (sites.ts parkForTheNight), the stop counting what it is paid", () => {
    let stop: Business | null = null;
    const r = both(
      (w, a) => {
        const t = truckOf(w, a);
        t.shiftStartT = 10;
        t.restShiftT = 0;
        setCash(w, a, 0); // the night's idling, a sink, takes it below zero before the stop is paid
        parkForTheNight(w, t, w.sites[0]!);
        stop = w.businesses[0]!;
      },
      (w, _a, b) => {
        business(w, b, "truckStop", -1, w.sites[0]!.id);
      },
    );
    expect(r.off.got).toBe(40);
    expect(r.off.owed).toBeUndefined();
    expect(r.on.got).toBe(0);
    expect(r.on.held).toBe(40);
    expect(r.on.w.businesses[0]!.netFd).toBe(r.on.got);
    expect(r.on.owed![0]!.count).toEqual({ businessId: 1 });
    earn(r.on.w, r.on.a, 10_000);
    releaseOwed(r.on.w);
    expect(r.on.w.businesses[0]!.netFd).toBeCloseTo(40, 6);
    expect(stop).not.toBeNull();
  });

  it("a shop's margin, a station's margin and a call-out fee (businesses.ts)", () => {
    const shop = both(
      (w, a) => void billService(w, a, 1_000, "repairs", "test:shop", w.businesses[0]!),
      (w, _a, b) => void business(w, b, "shop", DAL),
    );
    const margin = 1_000 * (1 - ON.businesses.kinds.shop.partsShare);
    expect(shop.off.got).toBeCloseTo(margin, 6);
    expect(shop.on.got + shop.on.held).toBeCloseTo(margin, 6);
    expect(shop.on.w.businesses[0]!.netFd).toBe(shop.on.got);
    expect(shop.on.held).toBeGreaterThan(0);

    const fuel = both(
      (w, a) => payFuelWith(w, a, w.businesses[0]!, 10_000, "test:fuel"),
      (w, _a, b) => void business(w, b, "fuelStation", DAL),
    );
    const fuelMargin = 10_000 * ON.businesses.kinds.fuelStation.marginPct;
    expect(fuel.off.got).toBeCloseTo(fuelMargin, 6);
    expect(fuel.on.got).toBe(0); // the pump took what it held
    expect(fuel.on.held).toBeCloseTo(fuelMargin, 2);

    const call = both(
      (w, a) => {
        const t = truckOf(w, a);
        t.targetPlace = PLACE_OF_HUB[HOU]!;
        t.targetHub = HOU;
        t.legMiles = placeLegMiles(w, t.place, t.targetPlace);
        t.remainingMi = t.legMiles - 5;
        setCash(w, a, 100);
        roadService(w, t, a, 1_000);
      },
      (w, _a, b) => void business(w, b, "shop", DAL),
    );
    expect(call.off.owed).toBeUndefined();
    expect(call.on.got + call.on.held).toBeCloseTo(call.off.got, 6);
    // The shop's margin and its call-out fee, one bill to one payee on one day, stand as one entry.
    expect(call.on.owed!.length).toBe(1);
    expect(call.on.owed![0]!.fd).toBeCloseTo(call.on.held, 6);
    expect(call.on.held).toBeGreaterThan(0);
  });

  it("paper paid from cash or an overdraft, and a broker's paper past its cash and bond (receivables.ts)", () => {
    const paper = both((w, a, b) => settleReceivable(w, { id: 1, payer: a.id, payeeId: b.id, holder: b.id, amountFd: 1_000, dueDay: 0 }));
    expect(paper.off.got).toBe(1_000);
    expect(paper.on.got).toBe(100);
    expect(paper.on.owed).toEqual([{ to: paper.on.b.id, fd: 900, ref: "receivable:1", day: 0 }]);

    const broker = [ON, OFF].map((cfg) => {
      const w = world(cfg);
      const a = company(w, "Desk", true, "broker");
      const b = company(w, "Payee");
      setCash(w, a, 100);
      setCash(w, b, 0);
      settleReceivable(w, { id: 1, payer: a.id, payeeId: b.id, holder: b.id, amountFd: 1_000, dueDay: 0 });
      return { got: cash(w, b), owed: a.owedTo, cash: cash(w, a) };
    });
    expect(broker[1]!.got).toBe(1_000);
    expect(broker[0]!.got).toBe(100);
    expect(broker[0]!.owed![0]!.fd).toBe(900);
    expect(broker[0]!.cash).toBe(broker[1]!.cash);

    // Quick pay on a company's paper (receivables.ts payNow).
    const quick = both(
      (w, a, b) => bill(w, { payer: a.id, payee: b, amountFd: 1_000, ref: "test:quick" }),
      (_w, _a, b) => {
        b.payTerms = "quick";
      },
    );
    const fee = 1_000 * ON.token.payment.quickPayPct;
    expect(quick.off.got).toBeCloseTo(1_000 - fee, 6);
    expect(quick.on.got).toBe(100);
    expect(quick.on.held).toBeCloseTo(900 - fee, 6);
  });

  it("a re-poster paying its hauler (fraud.ts) and its fall-off charge to the poster (board.ts giveUp)", () => {
    const rebroker = both((w, a, b) => {
      const load = { id: 99, doubleBroker: { companyId: a.id, upstreamRate: 2, pays: true } } as unknown as Load;
      const paid = settleDoubleBroker(w, load, b, 1_000, 1_200);
      expect(paid).toBe(w.cfg.insolvency.paysFromHoldings ? 100 : 1_000);
    });
    expect(rebroker.off.got).toBe(1_000);
    expect(rebroker.on.got).toBe(100);
    expect(rebroker.on.owed![0]!.count).toEqual({ revenue: true, fee: true, feeBuyer: 0 });
    const revenue = rebroker.on.b.operating.revenueFd;
    earn(rebroker.on.w, rebroker.on.a, 10_000);
    releaseOwed(rebroker.on.w);
    expect(rebroker.on.b.operating.revenueFd - revenue).toBe(900);

    const fallOff = both((w, a, b) => {
      for (let h = 0; h < 6 && w.loads.size === 0; h++) stepHour(w);
      const load = [...w.loads.values()].find((l) => l.status === "open")!;
      load.brokerId = b.id;
      load.doubleBroker = { companyId: a.id, upstreamRate: 2, pays: true };
      setCash(w, a, 10);
      setCash(w, b, 0);
      const before = b.operating.revenueFd;
      giveUp(w, load);
      // The poster's own fall-off charge to the shipper leaves its cash too: count the re-poster's part apart.
      (b as Company & { gotRevenue?: number }).gotRevenue = b.operating.revenueFd - before;
    });
    const got = (r: typeof fallOff.on) => (r.b as Company & { gotRevenue?: number }).gotRevenue!;
    expect(fallOff.off.owed).toBeUndefined();
    expect(got(fallOff.on)).toBe(10);
    expect(fallOff.on.held).toBeGreaterThan(0);
    expect(got(fallOff.on) + fallOff.on.held).toBeCloseTo(got(fallOff.off), 6);
  });
});

/** Steps until the board holds an open load and returns it. */
function openLoad(w: World): Load {
  for (let h = 0; h < 12 && ![...w.loads.values()].some((l) => l.status === "open"); h++) stepHour(w);
  return [...w.loads.values()].find((l) => l.status === "open")!;
}

/** `truck` takes `load` at `rate` and is at its receiver, unloading; the next hour delivers it (trips.ts deliver). */
function deliverNext(w: World, truck: Truck, load: Load, rate: number): void {
  load.status = "assigned";
  load.carrierId = truck.companyId;
  load.truckId = truck.id;
  load.clearedRate = rate;
  load.booked = true;
  startJob(w, truck, load, 0);
  truck.status = "unloading";
  truck.dwellMin = 1;
  truck.hub = truck.targetHub = load.dest;
  truck.place = truck.targetPlace = load.destPlace;
  truck.remainingMi = 0;
}

describe("a part paid later ends where the same part paid at once ends, on the payee's side", () => {
  const WEEK = (w: World) => w.cfg.time.gameMinutesPerDay * 7;

  it("a hauler on the NPC lease paid by a re-poster in two parts: the same cash, lessor's share, deposit and books as one paid in full", () => {
    const run = (reposterCash: number) => {
      const w = world(ON, 41);
      const hauler = formCompany(w, { name: "Hauler", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: true, human: true });
      const rep = company(w, "Re-poster");
      const truck = w.trucksByCompany.get(hauler.id)!.find((t) => t.lease === "npc")!;
      const load = openLoad(w);
      const gross = 2 * load.miles;
      truck.depositDueFd = truck.depositFd + 0.2 * gross; // the hold toward the deposit fills partway through the pay
      load.doubleBroker = { companyId: rep.id, upstreamRate: 2.2, pays: true };
      setCash(w, hauler, 1_000);
      setCash(w, rep, reposterCash);
      deliverNext(w, truck, load, 2);
      stepHour(w);
      expect(w.loads.has(load.id)).toBe(false);
      const heldFd = heldBack(w, rep);
      w.t += WEEK(w);
      earn(w, rep, 1_000_000);
      releaseOwed(w);
      const lease = w.ledger.totals.get("sink:npc_lease") ?? 0;
      return { heldFd, cash: cash(w, hauler), lease, deposit: truck.depositFd, burn: w.ledger.totals.get("sink:trade_burn") ?? 0, revenue: hauler.operating.revenueFd, cost: hauler.operating.costFd, locked: hauler.freePathLockedFd, owed: rep.owedTo };
    };
    const once = run(1_000_000);
    const twice = run(100);
    expect(once.heldFd).toBe(0);
    expect(twice.heldFd).toBeGreaterThan(0);
    expect(twice.owed).toBeUndefined();
    expect(twice.cash).toBeCloseTo(once.cash, 1);
    expect(Math.abs(twice.lease - once.lease)).toBeLessThanOrEqual(1); // cents
    expect(twice.deposit).toBeCloseTo(once.deposit, 6);
    expect(Math.abs(twice.burn - once.burn)).toBeLessThanOrEqual(1);
    expect(twice.revenue).toBeCloseTo(once.revenue, 6);
    expect(twice.cost).toBeCloseTo(once.cost, 1);
    expect(twice.locked).toBeCloseTo(once.locked, 6);
  });

  it("a week's lease rent in two parts: the lessor ends with the same cash and the same fee as when paid at once", () => {
    const run = (lesseeCash: number) => {
      const w = world(ON);
      const a = company(w, "Lessee");
      const b = company(w, "Lessor");
      setCash(w, a, 50_000);
      const t = addTruck(w, b, "owned", "workhorse", "van");
      addTruck(w, b, "owned", "workhorse", "van");
      expect(applyAction(w, b.id, { type: "offer_lease", truckId: t.id, weeklyFd: 500, minWeeks: 4 }).ok).toBe(true);
      expect(applyAction(w, a.id, { type: "take_lease", offerId: w.leaseOffers[0]!.id }).ok).toBe(true);
      setCash(w, a, lesseeCash);
      setCash(w, b, 0);
      billPlayerLeases(w);
      const heldFd = heldBack(w, a);
      w.t += WEEK(w);
      earn(w, a, 10_000);
      releaseOwed(w);
      return { heldFd, cash: cash(w, b), burn: w.ledger.totals.get("sink:trade_burn") ?? 0 };
    };
    const once = run(10_000);
    const twice = run(100);
    expect(once.heldFd).toBe(0);
    expect(twice.heldFd).toBe(400);
    expect(twice.cash).toBeCloseTo(once.cash, 6);
    expect(twice.burn).toBe(once.burn);
  });

  it("a shop's margin in two parts: the owner ends with the same cash and the shop with the same takings", () => {
    const run = (payerCash: number) => {
      const w = world(ON);
      const a = company(w, "Customer");
      const b = company(w, "Owner");
      const shop = business(w, b, "shop", DAL);
      setCash(w, a, payerCash);
      setCash(w, b, 0);
      billService(w, a, 1_000, "repairs", "test:shop", shop);
      const heldFd = heldBack(w, a);
      w.t += WEEK(w);
      earn(w, a, 10_000);
      releaseOwed(w);
      return { heldFd, cash: cash(w, b), net: shop.netFd };
    };
    const once = run(10_000);
    const twice = run(500);
    expect(once.heldFd).toBe(0);
    expect(twice.heldFd).toBeGreaterThan(0);
    expect(twice.cash).toBeCloseTo(once.cash, 6);
    expect(twice.net).toBeCloseTo(once.net, 6);
  });
});

describe("detention through a delivery (trips.ts payDetention)", () => {
  it("off, a person's brokerage pays its hauler the detention in full; on, a brokerage holding part of it pays that part and holds back the rest", () => {
    const run = (cfg: EconomyConfig) => {
      const w = world(cfg, 43);
      const hauler = company(w, "Hauler");
      const desk = company(w, "Desk", true, "broker");
      const truck = truckOf(w, hauler);
      const load = openLoad(w);
      load.brokerId = desk.id;
      desk.openBrokerLoads++;
      load.detention = { pickupH: 5, deliveryH: 0, fd: 500 };
      // What the brokerage holds once the board fee on the load is paid: 100 FD, or more if its shipper defaults.
      setCash(w, desk, 100 + cfg.board.posterFeePct * load.shipperRate * load.miles);
      setCash(w, hauler, 0);
      deliverNext(w, truck, load, 2);
      const log = postings(w);
      const revenue = hauler.operating.revenueFd;
      stepHour(w);
      expect(w.loads.has(load.id)).toBe(false);
      const paid = log.filter((p) => p.ref === `detention:${load.id}` && p.to === companyAccount(hauler.id)).reduce((s, p) => s + p.fd, 0);
      return { paid, owed: desk.owedTo, revenue: hauler.operating.revenueFd - revenue, haulerId: hauler.id, ref: `detention:${load.id}` };
    };
    const off = run(OFF);
    expect(off.paid).toBe(500);
    expect(off.owed).toBeUndefined();
    const on = run(ON);
    expect(on.paid).toBeGreaterThan(0);
    expect(on.paid).toBeLessThan(500);
    expect(on.owed).toEqual([{ to: on.haulerId, fd: 500 - on.paid, ref: on.ref, day: on.owed![0]!.day, count: { revenue: true } }]);
    expect(off.revenue - on.revenue).toBeCloseTo(500 - on.paid, 6);
  });
});

describe("a scripted run between two persons' companies", () => {
  it("the creditor never receives more than the payer held at each payment plus what the payer later earned", () => {
    const w = world(ON);
    const a = company(w, "Payer");
    const b = company(w, "Payee");
    setCash(w, a, 150);
    setCash(w, b, 0);
    const stop = business(w, b, "truckStop", -1, w.sites[0]!.id);
    const shop = business(w, b, "shop", DAL);
    const station = business(w, b, "fuelStation", DAL);
    const truck = truckOf(w, a);
    let billed = 0;
    let bound = 0; // what the payer held at each payment, plus what it earned since
    let received = 0;
    const got = () => cash(w, b);
    const pay = (f: () => void) => {
      const held = Math.max(0, cash(w, a));
      const before = got();
      const owedBefore = heldBack(w, a);
      f();
      const gain = got() - before;
      billed += gain + heldBack(w, a) - owedBefore;
      bound += Math.min(held, gain);
      expect(gain).toBeLessThanOrEqual(held + 1e-6);
    };
    for (let week = 0; week < 6; week++) {
      pay(() => void payCompany(w, a, b.id, 300, `test:rent:${week}`));
      pay(() => {
        truck.shiftStartT = week * 2 + 1;
        truck.restShiftT = week * 2;
        parkForTheNight(w, truck, w.sites[stop.site - 1]!);
      });
      pay(() => void billService(w, a, 800, "maintenance", `test:shop:${week}`, shop));
      pay(() => payFuelWith(w, a, station, 1_000, `test:fuel:${week}`));
      pay(() => settleReceivable(w, { id: 100 + week, payer: a.id, payeeId: b.id, holder: b.id, amountFd: 250, dueDay: 0 }));
      received = got();
      expect(received).toBeLessThanOrEqual(bound + 1e-6);
      const income = week % 2 === 0 ? 200 : 900;
      earn(w, a, income);
      bound += income;
      releaseOwed(w);
      expect(got()).toBeLessThanOrEqual(bound + 1e-6);
    }
    // Once the payer is at zero or above, everything held back is paid.
    earn(w, a, 60_000);
    bound += 60_000;
    releaseOwed(w);
    expect(a.owedTo).toBeUndefined();
    expect(got()).toBeCloseTo(billed, 4);
    expect(got()).toBeLessThanOrEqual(bound + 1e-6);
    expect(stop.netFd + shop.netFd + station.netFd).toBeCloseTo(got() - 6 * 300 - 6 * 250, 4);
  });
});

describe("the checkpoint", () => {
  it("a world holding bills back goes through the checkpoint writer and reader and steps on identically", () => {
    const make = () => {
      const w = world(ON, 31);
      const a = company(w, "Payer");
      const b = company(w, "Payee");
      setCash(w, a, 300);
      payCompany(w, a, b.id, 1_000, "test:one");
      payCompany(w, a, b.id, 250, "test:two", { revenue: true });
      return w;
    };
    const a = make();
    const b = make();
    expect(a.companies[0]!.owedTo!.length).toBe(2);
    const r = decodeWorld(encodeWorld(a), { cfg: a.cfg, net: a.net, feeds: a.feeds }).w;
    expect(r.companies[0]!.owedTo).toEqual(b.companies[0]!.owedTo);
    expect(encodeWorld(r)).toBe(encodeWorld(b));
    earn(r, r.companies[0]!, 900);
    earn(b, b.companies[0]!, 900);
    for (let h = 0; h < 8 * 24; h++) {
      stepHour(r);
      stepHour(b);
    }
    expect(r.companies[0]!.owedTo).toEqual(b.companies[0]!.owedTo);
    expect(r.companies[0]!.owedTo!.length).toBeLessThan(2);
    expect(encodeWorld(r)).toBe(encodeWorld(b));
  });
});

describe("the bots' world does not move", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
  function botsWorld(cfg: EconomyConfig): string {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_214 });
    populate(w, { freeOwnerOperators: 16, fleets: 3, brokers: 3 });
    for (let h = 0; h < 10 * 24; h++) stepHour(w, ruleBotHook);
    const books = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating, c.orders, c.owedTo]);
    return sha(JSON.stringify({ t: w.t, next: w.nextLoadId, books, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, staff: w.staff, rng: w.rng, accounts: [...w.ledger.accounts()] }));
  }

  it("a bots-only world on the live levers steps ten days the same with the switch on and off", () => {
    expect(botsWorld(LIVE)).toBe(botsWorld(applyLevers(LIVE, { "insolvency.paysFromHoldings": false })));
  }, 300_000);
});

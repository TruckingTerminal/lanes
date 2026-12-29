import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  applyAction,
  billPlayerLeases,
  checkSolvency,
  companyAccount,
  createWorld,
  emptyStock,
  factoringLog,
  fmtInt,
  formCompany,
  holdsFd,
  leaseTruck,
  MILESTONES,
  openLogbook,
  owedAccount,
  processLiquidations,
  releaseOwed,
  reserveAccount,
  restart,
  salesTaxOn,
  startLiquidation,
  stepHour,
  truckValue,
  windDownStep,
  type Business,
  type Company,
  type GameEvent,
  type Truck,
  type World,
} from "../src/index.js";

/**
 * The next ruleset's engine, part 3. assets.playerLeases.cashBacked (playerLeases.ts), for a person's company: an offer's
 * weekly rent is at most 3% of the tractor's value; a lease is taken only holding two weeks' rent; a hand-back inside the
 * minimum term is refused unless the lessee holds the rest of the term. What it holds is solvency.ts holdsFd, cash and the
 * Reserve, the figure payCompany pays from. assets.leasedInNotOwned (playerLeases.ts ownsTruck): a tractor a person's
 * company leases in from another company is not its own.
 */
const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);

// The live levers (both switches on), no breakdowns, the unlock ladder off.
const ON: EconomyConfig = {
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
};
const CASH_OFF = applyLevers(ON, { "assets.playerLeases.cashBacked": false });
const OWNED_OFF = applyLevers(ON, { "assets.leasedInNotOwned": false });

const DAY = ON.time.gameMinutesPerDay;
const world = (cfg: EconomyConfig, seed = 7): World => createWorld({ cfg, net, feeds: neutralFeeds, seed });

/** A carrier at Dallas, a person's unless `human` is false. */
function company(w: World, name: string, human = true): Company {
  const c = formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human });
  c.authority.since -= 400;
  return c;
}

const cash = (w: World, c: Company) => w.ledger.balance(companyAccount(c.id));
const heldBack = (w: World, c: Company) => w.ledger.balance(owedAccount(c.id));
const companiesFd = (w: World) => w.companies.reduce((s, c) => s + cash(w, c), 0);
const flow = (w: World, tag: string) => (w.ledger.totals.get(tag) ?? 0) / 100;

/** Sets a company's cash to exactly `fd`: a grant up, a fine down. */
function setCash(w: World, c: Company, fd: number): void {
  const d = Math.round((fd - cash(w, c)) * 100) / 100;
  if (d > 0) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), d, "test");
  else if (d < 0) w.ledger.post(w.t, companyAccount(c.id), "sink:fines", -d, "test");
}

/** FD earned from outside the game (a grant), as freight pay would come. */
const earn = (w: World, c: Company, fd: number) => w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), fd, "test");
/** A bill to the world (a fine). */
const fine = (w: World, c: Company, fd: number) => w.ledger.post(w.t, companyAccount(c.id), "sink:fines", fd, "test");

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

/** Every account's balance. */
const balances = (w: World) => new Map([...w.ledger.accounts()]);

/** The tractor's value as offerLease reads it: the tractor alone. */
const tractorValue = (w: World, t: Truck) => truckValue(w, { ...t, trailerId: 0 });

/** An owned rig of `c`'s, offered for lease at `weeklyFd` for `minWeeks`; returns the truck and the offer's id. */
function offer(w: World, c: Company, weeklyFd: number, minWeeks: number): { truck: Truck; offerId: number } {
  const truck = addTruck(w, c, "owned", "workhorse", "van");
  const r = applyAction(w, c.id, { type: "offer_lease", truckId: truck.id, weeklyFd, minWeeks });
  expect(r).toEqual({ ok: true });
  return { truck, offerId: w.leaseOffers.at(-1)!.id };
}

/** `lessor` offers a tractor at `weeklyFd` for `minWeeks`, and `lessee` takes it holding `holds` (all rent then 0). */
function leased(w: World, lessor: Company, lessee: Company, weeklyFd: number, minWeeks: number, holds = 2 * weeklyFd): Truck {
  const { truck, offerId } = offer(w, lessor, weeklyFd, minWeeks);
  setCash(w, lessee, holds);
  expect(applyAction(w, lessee.id, { type: "take_lease", offerId })).toEqual({ ok: true });
  expect(truck.companyId).toBe(lessee.id);
  return truck;
}

const week = (w: World) => (w.t += 7 * DAY);

describe("the switches", () => {
  it("are off in the base config and on in the live levers, with the ruling's numbers", () => {
    expect(economyConfig.assets.playerLeases.cashBacked).toBe(false);
    expect(economyConfig.assets.leasedInNotOwned).toBe(false);
    expect(LIVE.assets.playerLeases.cashBacked).toBe(true);
    expect(LIVE.assets.leasedInNotOwned).toBe(true);
    expect(economyConfig.assets.playerLeases.takeWeeks).toBe(2);
    expect(economyConfig.assets.playerLeases.maxWeeklyShareOfValue).toBe(0.03);
  });
});

describe("cashBacked off: as before", () => {
  it("a person's offer over 3% of value, a take holding nothing and a hand-back short of the term all go through", () => {
    const w = world(CASH_OFF);
    const lessor = company(w, "Lessor");
    const lessee = company(w, "Lessee");
    const truck = addTruck(w, lessor, "owned", "workhorse", "van");
    const over = Math.ceil(0.04 * tractorValue(w, truck));
    expect(applyAction(w, lessor.id, { type: "offer_lease", truckId: truck.id, weeklyFd: over, minWeeks: 4 })).toEqual({ ok: true });
    setCash(w, lessee, 0);
    setCash(w, lessor, 0);
    expect(applyAction(w, lessee.id, { type: "take_lease", offerId: w.leaseOffers[0]!.id })).toEqual({ ok: true });
    expect(applyAction(w, lessee.id, { type: "return_lease", truckId: truck.id })).toEqual({ ok: true });
    expect(truck.companyId).toBe(lessor.id);
    // insolvency.paysFromHoldings: the lessee held nothing, so the whole rest is held back for the lessor.
    expect(cash(w, lessor)).toBe(0);
    expect(heldBack(w, lessee)).toBe(4 * over);
  });
});

describe("cashBacked: the offer", () => {
  it("a person's offer over 3% of the tractor's value is refused with the ruling's words; one at 3% is taken", () => {
    const w = world(ON);
    const lessor = company(w, "Lessor");
    const truck = addTruck(w, lessor, "owned", "workhorse", "van");
    const value = tractorValue(w, truck);
    const cap = 0.03 * value;
    const before = balances(w);
    const r = applyAction(w, lessor.id, { type: "offer_lease", truckId: truck.id, weeklyFd: Math.floor(cap) + 1, minWeeks: 4 });
    expect(r).toEqual({ ok: false, reason: `The rent for this tractor can be at most ${fmtInt(Math.floor(cap))} FD a week: 3% of its ${fmtInt(value)} FD value.` });
    expect(w.leaseOffers).toHaveLength(0);
    expect(truck.status).toBe("idle");
    expect(balances(w)).toEqual(before);
    expect(applyAction(w, lessor.id, { type: "offer_lease", truckId: truck.id, weeklyFd: Math.round(cap * 100) / 100, minWeeks: 4 })).toEqual({ ok: true });
    expect(w.leaseOffers[0]!.weeklyFd).toBe(Math.round(cap * 100) / 100);
  });

  it("reads the tractor alone, not the trailer it pulls", () => {
    const w = world(ON);
    const lessor = company(w, "Lessor");
    const truck = addTruck(w, lessor, "owned", "workhorse", "reefer");
    expect(truck.trailerId).toBeGreaterThan(0);
    const alone = tractorValue(w, truck);
    expect(truckValue(w, truck)).toBeGreaterThan(alone);
    const r = applyAction(w, lessor.id, { type: "offer_lease", truckId: truck.id, weeklyFd: Math.floor(0.03 * alone) + 1, minWeeks: 4 });
    expect(r.ok).toBe(false);
  });

  it("a bot's offer is unchanged: over 3% of value it is taken", () => {
    const w = world(ON);
    const bot = company(w, "Bot", false);
    const truck = addTruck(w, bot, "owned", "workhorse", "van");
    expect(applyAction(w, bot.id, { type: "offer_lease", truckId: truck.id, weeklyFd: Math.ceil(0.05 * tractorValue(w, truck)), minWeeks: 4 })).toEqual({ ok: true });
  });
});

describe("cashBacked: taking a lease", () => {
  it("a person holding 4,680 cannot take a lease at 2,341 a week, and can take one at 2,340; nothing moves at the take", () => {
    const w = world(ON);
    const bot = company(w, "Bot", false);
    const p = company(w, "Person");
    const { truck, offerId } = offer(w, bot, 2_341, 4);
    setCash(w, p, 4_680);
    const before = balances(w);
    expect(applyAction(w, p.id, { type: "take_lease", offerId })).toEqual({ ok: false, reason: "To take this lease, you need two weeks' rent in hand: 4,682 FD. You have 4,680 FD." });
    expect(truck.companyId).toBe(bot.id);
    expect(w.leaseOffers[offerId - 1]!.status).toBe("open");
    expect(applyAction(w, bot.id, { type: "withdraw_lease_offer", offerId })).toEqual({ ok: true });
    expect(applyAction(w, bot.id, { type: "offer_lease", truckId: truck.id, weeklyFd: 2_340, minWeeks: 4 })).toEqual({ ok: true });
    expect(applyAction(w, p.id, { type: "take_lease", offerId: w.leaseOffers.at(-1)!.id })).toEqual({ ok: true });
    expect(truck.companyId).toBe(p.id);
    expect(balances(w)).toEqual(before);
  });

  it("counts the Reserve as held, as payCompany does", () => {
    const w = world(ON);
    const bot = company(w, "Bot", false);
    const p = company(w, "Person");
    const { offerId } = offer(w, bot, 2_340, 4);
    setCash(w, p, 2_000);
    w.ledger.post(w.t, "faucet:starting_grant", reserveAccount(p.id), 2_679, "test");
    expect(holdsFd(w, p.id)).toBe(4_679);
    expect(applyAction(w, p.id, { type: "take_lease", offerId })).toEqual({ ok: false, reason: "To take this lease, you need two weeks' rent in hand: 4,680 FD. You have 4,679 FD." });
    w.ledger.post(w.t, "faucet:starting_grant", reserveAccount(p.id), 1, "test");
    expect(applyAction(w, p.id, { type: "take_lease", offerId })).toEqual({ ok: true });
  });

  it("a bot takes a lease holding nothing, as before", () => {
    const w = world(ON);
    const lessor = company(w, "Lessor");
    const bot = company(w, "Bot", false);
    const { offerId } = offer(w, lessor, 500, 4);
    setCash(w, bot, 0);
    expect(applyAction(w, bot.id, { type: "take_lease", offerId })).toEqual({ ok: true });
  });
});

describe("cashBacked: handing back inside the minimum term", () => {
  it("is refused while the lessee holds less than the rest, naming the day it goes back free; accepted once it holds it, paying exactly the rest", () => {
    const w = world(ON);
    const lessor = company(w, "Lessor");
    const p = company(w, "Person");
    const truck = leased(w, lessor, p, 500, 4);
    setCash(w, lessor, 0);
    setCash(w, p, 1_999);
    const before = balances(w);
    expect(applyAction(w, p.id, { type: "return_lease", truckId: truck.id })).toEqual({
      ok: false,
      reason: `Handing Truck ${truck.id} back before day 28 costs the rent for the rest of its term, 2,000 FD, and you have 1,999 FD. You can hand it back for free from day 28.`,
    });
    expect(truck.companyId).toBe(p.id);
    expect(balances(w)).toEqual(before);
    earn(w, p, 1);
    const rental = flow(w, "sink:trailer_rent");
    expect(applyAction(w, p.id, { type: "return_lease", truckId: truck.id })).toEqual({ ok: true });
    expect(truck.companyId).toBe(lessor.id);
    expect(cash(w, lessor)).toBe(2_000);
    expect(cash(w, p)).toBe(-(flow(w, "sink:trailer_rent") - rental)); // the rest of the term, then the rented trailer's weeks
    expect(p.owedTo).toBeUndefined();
  });

  it("from the day it goes back free, a hand-back holding nothing goes through and pays the lessor nothing", () => {
    const w = world(ON);
    const lessor = company(w, "Lessor");
    const p = company(w, "Person");
    const truck = leased(w, lessor, p, 500, 4);
    setCash(w, p, 0);
    w.t = 28 * DAY;
    const lessorFd = cash(w, lessor);
    const log = postings(w);
    expect(applyAction(w, p.id, { type: "return_lease", truckId: truck.id })).toEqual({ ok: true });
    expect(truck.companyId).toBe(lessor.id);
    expect(cash(w, lessor)).toBe(lessorFd);
    expect(log.filter((x) => !x.ref.startsWith("rent:trailer:"))).toEqual([]); // only the rented trailer's weeks
    expect(p.owedTo).toBeUndefined();
  });

  it("a bot lessee winding down inside a person's term pays only what it holds; the rest is held back, and lost at its retirement", () => {
    const w = world(ON);
    const lessor = company(w, "Lessor");
    const bot = company(w, "Bot", false);
    const truck = leased(w, lessor, bot, 500, 4, 0);
    setCash(w, lessor, 0);
    setCash(w, bot, 300);
    const seen = events(w);
    const log = postings(w);
    windDownStep(w, bot);
    expect(truck.companyId).toBe(lessor.id);
    expect(cash(w, lessor)).toBe(300);
    expect(seen).toContainEqual({ kind: "heldBack", companyId: lessor.id, payerId: bot.id, payeeId: lessor.id, billFd: 2_000, paidFd: 300, heldFd: 1_700, ref: `lease:term:${truck.id}` });
    // Nothing left to run, the bot retires (population.ts): what it held back goes to sink:unpaid before its write-off.
    expect(bot.retiredDay).toBeDefined();
    expect(log.find((x) => x.to === "sink:unpaid")).toEqual({ from: owedAccount(bot.id), to: "sink:unpaid", fd: 1_700, ref: `unpaid:${bot.id}` });
    expect(heldBack(w, bot)).toBe(0);
  });
});

describe("cashBacked: the weekly rent", () => {
  it("a lessee holding part of the week's rent pays that part, the rest is held back, released as it climbs back and sunk at its restart", () => {
    const w = world(ON);
    const lessor = company(w, "Lessor");
    const p = company(w, "Person");
    const truck = leased(w, lessor, p, 500, 4);
    setCash(w, lessor, 0);
    setCash(w, p, 300);
    billPlayerLeases(w);
    const share = ON.token.settlementFee.share;
    expect(cash(w, lessor)).toBeCloseTo(300 * (1 - share), 6);
    expect(heldBack(w, p)).toBe(200);
    expect(cash(w, p)).toBe(-200);
    earn(w, p, 100);
    releaseOwed(w);
    expect(cash(w, lessor)).toBeCloseTo(400 * (1 - share), 6);
    expect(heldBack(w, p)).toBe(100);
    p.liquidatingSince = 0;
    const log = postings(w);
    restart(w, p);
    const unpaid = log.findIndex((x) => x.to === "sink:unpaid");
    const writeoff = log.findIndex((x) => x.from === "faucet:bankruptcy_writeoff");
    expect(log[unpaid]).toEqual({ from: owedAccount(p.id), to: "sink:unpaid", fd: 100, ref: `unpaid:${p.id}` });
    expect(writeoff).toBeGreaterThan(unpaid);
    expect(log[writeoff]!.fd).toBe(100);
    expect(heldBack(w, p)).toBe(0);
    expect(truck.lessorId).toBe(lessor.id);
  });

  it("a wind-up ends the lease with the rest of the term waived", () => {
    const w = world(ON);
    const lessor = company(w, "Lessor");
    const p = company(w, "Person");
    const truck = leased(w, lessor, p, 500, 4);
    setCash(w, lessor, 0);
    setCash(w, p, 0);
    p.liquidatingSince = 0;
    const log = postings(w);
    processLiquidations(w);
    expect(truck.companyId).toBe(lessor.id);
    expect(truck.lessorId).toBe(0);
    expect(cash(w, lessor)).toBe(0);
    expect(log.filter((x) => x.ref.startsWith("lease:"))).toEqual([]);
    expect(p.owedTo).toBeUndefined();
  });
});

describe("three longer runs, each in a fresh world", () => {
  it("1. a bot's tractor at 10,000 a week for 52 weeks: a person holding 4,680 is refused, and nothing moves", () => {
    const w = world(ON);
    const bot = company(w, "Bot", false);
    const p = company(w, "Person");
    const { truck, offerId } = offer(w, bot, 10_000, 52);
    setCash(w, p, 4_680);
    const sum = companiesFd(w);
    const before = balances(w);
    const writeoff = flow(w, "faucet:bankruptcy_writeoff");
    expect(applyAction(w, p.id, { type: "take_lease", offerId })).toEqual({ ok: false, reason: "To take this lease, you need two weeks' rent in hand: 20,000 FD. You have 4,680 FD." });
    expect(balances(w)).toEqual(before);
    expect(companiesFd(w)).toBe(sum);
    expect(flow(w, "faucet:bankruptcy_writeoff")).toBe(writeoff);
    expect(truck.companyId).toBe(bot.id);
  });

  /**
   * A person's tractor at 3% of its value (to the whole FD below) for 52 weeks, taken by a second person's company holding
   * exactly two weeks' rent, which then spends its cash to nothing on a business a third company lists, owes the world
   * 500 FD, and has four weeks' rent come due. `climb`: before the fourth check it earns its way back above zero.
   */
  function run(climb: boolean) {
    const w = world(ON);
    const lessor = company(w, "Lessor");
    const lessee = company(w, "Lessee");
    const third = company(w, "Seller");
    const truck = addTruck(w, lessor, "owned", "workhorse", "van");
    // At 3% of its value, to the whole step below at which two weeks' rent buys the listing, its sales tax included, to
    // the cent: rent = unit × m and the asking price 200 × m.
    const unit = Math.round((1 + salesTaxOn(w, 100) / 100) * 100);
    const m = Math.floor((0.03 * tractorValue(w, truck)) / unit);
    const rent = unit * m;
    const ask = 200 * m;
    expect(ask + salesTaxOn(w, ask)).toBeCloseTo(2 * rent, 6);
    expect(rent).toBeGreaterThan(1_500); // a week's rent and the 500 put the lessee past the wind-up line at the first check
    expect(applyAction(w, lessor.id, { type: "offer_lease", truckId: truck.id, weeklyFd: rent, minWeeks: 52 })).toEqual({ ok: true });
    const offerId = w.leaseOffers.at(-1)!.id;
    setCash(w, lessor, 10_000);
    setCash(w, lessee, 2 * rent);
    setCash(w, third, 0);
    const shop: Business = { id: w.businesses.length + 1, kind: "shop", ownerId: third.id, hub: lessee.homeHub, site: 0, boughtDay: 0, bondFd: 0, markup: 1, parkingFd: 0, netFd: 0, purchaseFd: 0, stock: emptyStock(), soldMonth: 0, soldLastMonth: 0 };
    w.businesses.push(shop);
    const start = { sum: companiesFd(w), pair: cash(w, lessor) + cash(w, lessee), lessor: cash(w, lessor) };
    const tags = ["faucet:bankruptcy_writeoff", "faucet:starting_grant", "sink:unpaid", "sink:fines", "sink:market_fee", "sink:trade_burn", "sink:sales_tax", "sink:trailer_rent"];
    const flows0 = new Map(tags.map((t) => [t, flow(w, t)]));
    const moved = (t: string) => flow(w, t) - flows0.get(t)!;

    // The take, then a hand-back refused: it holds two weeks' rent, not the rest of the term.
    expect(applyAction(w, lessee.id, { type: "take_lease", offerId })).toEqual({ ok: true });
    const back = applyAction(w, lessee.id, { type: "return_lease", truckId: truck.id });
    expect(back).toEqual({ ok: false, reason: `Handing Truck ${truck.id} back before day 364 costs the rent for the rest of its term, ${fmtInt(52 * rent)} FD, and you have ${fmtInt(2 * rent)} FD. You can hand it back for free from day 364.` });

    // It spends its cash to nothing on a listing from a third company.
    expect(applyAction(w, third.id, { type: "list_asset_sale", kind: "business", refId: shop.id, askFd: ask })).toEqual({ ok: true });
    expect(applyAction(w, lessee.id, { type: "buy_asset_sale", saleId: w.assetSales.at(-1)!.id })).toEqual({ ok: true });
    expect(cash(w, lessee)).toBe(0);
    fine(w, lessee, 500); // its debt to the world

    const seen = events(w);
    let receipts = 0;
    let owedBy = 0; // what the lessee held at each bill, up to the bill
    const share = ON.token.settlementFee.share;
    for (let n = 1; n <= 4; n++) {
      week(w);
      const held = holdsFd(w, lessee.id);
      const before = cash(w, lessor);
      billPlayerLeases(w);
      expect(cash(w, lessor) - before).toBeCloseTo(Math.max(0, Math.min(rent, held)) * (1 - share), 6);
      owedBy += Math.max(0, Math.min(rent, held));
      receipts += cash(w, lessor) - before;
      expect(heldBack(w, lessee)).toBe(n * rent); // all of it held back
      if (climb && n === 4) earn(w, lessee, 4 * rent + 600);
      const beforeRelease = cash(w, lessor);
      releaseOwed(w);
      receipts += cash(w, lessor) - beforeRelease;
      checkSolvency(w);
      if (!climb || n < 4) expect(lessee.weeksInDebt).toBe(n);
    }
    return { w, lessor, lessee, truck, rent, start, moved, seen, receipts, owedBy, share };
  }

  it("2. a lessee that cannot pay is wound up and restarts: the lessor got what it held, the held-back rent was sunk before the write-off, the tractor came home", () => {
    const { w, lessor, lessee, truck, rent, start, moved, receipts, owedBy } = run(false);
    expect(owedBy).toBe(0);
    expect(receipts).toBe(0); // the lessor's receipts are what the lessee held at each bill
    expect(lessee.liquidatingSince).not.toBeNull(); // wound up at the fourth check
    expect(heldBack(w, lessee)).toBe(4 * rent);
    w.t += w.cfg.insolvency.restartAfterDays * DAY;
    const log = postings(w);
    processLiquidations(w); // the tractor goes home idle; the fleet is gone and its days are out: the restart
    expect(lessee.liquidatingSince).toBeNull();
    const unpaid = log.findIndex((x) => x.to === "sink:unpaid");
    const writeoff = log.findIndex((x) => x.from === "faucet:bankruptcy_writeoff");
    expect(log[unpaid]).toEqual({ from: owedAccount(lessee.id), to: "sink:unpaid", fd: 4 * rent, ref: `unpaid:${lessee.id}` });
    expect(writeoff).toBeGreaterThan(unpaid);
    expect(moved("sink:unpaid")).toBe(4 * rent);
    // Its debt to the world (the 500, and the rented trailer's weeks at the hand-back) plus the held-back rent.
    expect(moved("sink:trailer_rent")).toBeGreaterThan(0);
    expect(moved("faucet:bankruptcy_writeoff")).toBeCloseTo(500 + moved("sink:trailer_rent") + 4 * rent, 6);
    expect(truck.companyId).toBe(lessor.id);
    expect(truck.lessorId).toBe(0);
    expect(cash(w, lessor)).toBe(start.lessor);
    expect(cash(w, lessor) + cash(w, lessee)).toBeLessThanOrEqual(start.pair);
    expect(heldBack(w, lessee)).toBe(0);
    // The companies' FD summed: what left them went to the sinks, and the write-off is no more than what was sunk with it.
    expect(companiesFd(w) - start.sum).toBeCloseTo(moved("faucet:bankruptcy_writeoff") - moved("sink:unpaid") - moved("sink:fines") - moved("sink:trailer_rent") - moved("sink:market_fee") - moved("sink:trade_burn") - moved("sink:sales_tax"), 6);
    expect(moved("faucet:starting_grant")).toBe(0);
    w.ledger.assertBalanced();
  });

  it("3. a lessee that earns its way back before the fourth check pays every week's rent in full through the releases and keeps the tractor", () => {
    const { w, lessor, lessee, truck, rent, start, moved, seen, receipts, share } = run(true);
    expect(lessee.liquidatingSince).toBeNull();
    expect(lessee.weeksInDebt).toBe(0);
    expect(heldBack(w, lessee)).toBe(0);
    expect(lessee.owedTo).toBeUndefined();
    const paid = seen.filter((e) => e.kind === "owedPaid" && e.companyId === lessor.id).reduce((s, e) => s + (e.kind === "owedPaid" ? e.paidFd : 0), 0);
    expect(paid).toBe(4 * rent);
    expect(receipts).toBeCloseTo(4 * rent * (1 - share), 6); // the settlement fee on the rent as the lessor receives it
    expect(cash(w, lessor)).toBeCloseTo(start.lessor + 4 * rent * (1 - share), 6);
    expect(truck.companyId).toBe(lessee.id);
    expect(truck.lessorId).toBe(lessor.id);
    expect(moved("faucet:bankruptcy_writeoff")).toBe(0);
    expect(moved("sink:unpaid")).toBe(0);
    expect(companiesFd(w) - start.sum).toBeCloseTo(moved("faucet:starting_grant") - moved("sink:fines") - moved("sink:market_fee") - moved("sink:trade_burn") - moved("sink:sales_tax"), 6);
    w.ledger.assertBalanced();
  });
});

describe("leasedInNotOwned: a tractor leased in is not owned", () => {
  /** A person's company running only a tractor leased in from a bot, and a person's lessor with one owned and one leased out. */
  function setup(cfg: EconomyConfig) {
    const w = world(cfg);
    const bot = company(w, "Bot", false);
    const p = company(w, "Lessee");
    const lessor = company(w, "Lessor");
    const inTruck = leased(w, bot, p, 500, 4, 50_000);
    addTruck(w, lessor, "owned", "workhorse", "van");
    const outTruck = leased(w, lessor, company(w, "Other", false), 500, 4, 0);
    expect(outTruck.lessorId).toBe(lessor.id);
    return { w, p, lessor, inTruck };
  }
  const both = <T>(f: (s: ReturnType<typeof setup>) => T) => ({ on: f(setup(ON)), off: f(setup(OWNED_OFF)) });

  it("the logbook's owned count and truck1", () => {
    const truck1 = MILESTONES.find((m) => m.id === "truck1")!;
    const r = both(({ w, p, lessor }) => {
      const lb = openLogbook(w, p, 0); // a book opened before the lease, with no truck owned
      const count = lb.base.ownedTrucks;
      lb.base.ownedTrucks = 0;
      return { lessee: count, truck1: truck1.reached(w, p, lb), lessor: openLogbook(w, lessor, 0).base.ownedTrucks };
    });
    expect(r.on).toEqual({ lessee: 0, truck1: false, lessor: 1 });
    expect(r.off).toEqual({ lessee: 1, truck1: true, lessor: 1 });
  });

  it("an NPC extra lease needs an owned truck first (capacity.ts leaseTruck), in its present words", () => {
    const r = both(({ w, p }) => leaseTruck(w, p, "van"));
    expect(r.on).toBe("you need to own a truck before leasing more");
    expect(r.off).toBeNull();
  });

  it("the first truck's dealer supply (actions.ts buy_asset)", () => {
    const r = both(({ w, p }) => {
      expect(w.starterReserve.workhorse).toBeGreaterThan(0);
      w.supply.tractor.workhorse = w.starterReserve.workhorse; // only the starters' reserve is left
      setCash(w, p, 1_000_000);
      return applyAction(w, p.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false, tractorOnly: true });
    });
    expect(r.on).toEqual({ ok: true });
    expect(r.off).toEqual({ ok: false, reason: "none of those are left" });
  });

  it("the spare-trailer count without a yard (actions.ts buy_trailer), in its present words", () => {
    const r = both(({ w, p }) => {
      expect(p.yard).toBe("none");
      setCash(w, p, 1_000_000);
      return applyAction(w, p.id, { type: "buy_trailer", trailer: "van" });
    });
    expect(r.on).toEqual({ ok: false, reason: "you need a yard for a spare trailer" });
    expect(r.off).toEqual({ ok: true });
  });

  it("the factoring log's owned count at a liquidation (solvency.ts startLiquidation); the lessor's own count is the same", () => {
    const r = both(({ w, p, lessor }) => {
      startLiquidation(w, p);
      startLiquidation(w, lessor);
      return factoringLog(w).liquidations.map((l) => [l.companyId === p.id ? "lessee" : "lessor", l.ownedTrucks]);
    });
    expect(r.on).toEqual([["lessee", 0], ["lessor", 1]]);
    expect(r.off).toEqual([["lessee", 1], ["lessor", 1]]);
  });

  it("a bot's leased-in tractor still counts as owned (the rule binds a person's company)", () => {
    const w = world(ON);
    const lessor = company(w, "Lessor");
    const bot = company(w, "Bot", false);
    leased(w, lessor, bot, 500, 4, 0);
    setCash(w, bot, 1_000_000);
    expect(openLogbook(w, bot, 0).base.ownedTrucks).toBe(1);
    expect(leaseTruck(w, bot, "van")).toBeNull();
  });
});

describe("the bots' world does not move", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
  function botsWorld(cfg: EconomyConfig): string {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_214 });
    populate(w, { freeOwnerOperators: 16, fleets: 3, brokers: 3 });
    for (let h = 0; h < 10 * 24; h++) stepHour(w, ruleBotHook);
    const books = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating, c.orders, c.owedTo]);
    return sha(JSON.stringify({ t: w.t, next: w.nextLoadId, books, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, staff: w.staff, rng: w.rng, leases: w.leaseOffers, accounts: [...w.ledger.accounts()] }));
  }

  it("a bots-only world on the live levers steps ten days the same with both switches on and off", () => {
    expect(botsWorld(LIVE)).toBe(botsWorld(applyLevers(LIVE, { "assets.playerLeases.cashBacked": false, "assets.leasedInNotOwned": false })));
  }, 300_000);
});

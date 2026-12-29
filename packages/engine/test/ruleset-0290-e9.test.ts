import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, COMMODITIES, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  applyAction,
  capitalCallBackOf,
  companyAccount,
  contractStakeAccount,
  createWorld,
  decodeWorld,
  encodeWorld,
  formCompany,
  lendNowFd,
  placeMiles,
  noShow,
  partnerOf,
  loanFloorFd,
  loanStakeAccount,
  payCompany,
  payOffCost,
  POOL_ACCOUNT,
  purchaseLoanOn,
  releaseLoad,
  restart,
  scrapOwnedTractor,
  startLiquidation,
  stepHour,
  tenderReleaseCost,
  tractorScrapFd,
  tradeInLoanBlock,
  truckValue,
  weeklyPurchaseLoans,
  writeOffRig,
  type Company,
  type Contract,
  type GameEvent,
  type Load,
  type Loan,
  type PurchaseLoan,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { seatDriver } from "../src/world.js";

/**
 * The next ruleset's engine, part 9, for a person's company. equipmentFinance.lenderHoldsTruck: a truck with a loan on it is
 * the lender's security until the loan is paid off: not leased out nor scrapped by its owner, not sold or traded in for less
 * than its loans owe, a truck on lease or for sale not borrowed against, a leased-out tractor's loan settled when it leaves
 * the game and taken back from the lessee when in default; what a truck brings pays its loan before anything else its owner
 * owes, and a purchase loan may be paid off early. contracts.releaseCountsRefused: an accepted tender released before pickup
 * or not shown for counts as refused, the stake slashed less the claim. safety.maintenance.deferredAnyDay: the week is marked
 * when the maintenance policy is switched to deferred. insolvency.capitalCallBack: at the restart after a wind-up, capital moved to the
 * owner's other company in the 84 days before is called back first. A bot is unchanged.
 */
const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);

// The live levers (the switches on), no breakdowns, the unlock ladder off.
const ON: EconomyConfig = {
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
};
const HOLD_OFF = applyLevers(ON, { "equipmentFinance.lenderHoldsTruck": false });
const RELEASE_OFF = applyLevers(ON, { "contracts.releaseCountsRefused": false });
const DEFER_OFF = applyLevers(ON, { "safety.maintenance.deferredAnyDay": false });
const CALL_OFF = applyLevers(ON, { "insolvency.capitalCallBack.enabled": false });

const DAL = net.hubs.findIndex((h) => h.id === "DAL");
const lane = net.lanes.find((l) => l.origin === DAL && l.miles > 300 && l.miles < 600)!;
const DRY = COMMODITIES.findIndex((c) => c.equipment === "van" && c.spoilHours === null);
const DAY = economyConfig.time.gameMinutesPerDay;

const world = (cfg: EconomyConfig, seed = 7): World => createWorld({ cfg, net, feeds: neutralFeeds, seed });
// A town 40 to 80 miles from Dallas: a tender picked up there leaves a truck at the Dallas hub on its way to it a while.
const TOWN = (() => {
  const w = world(ON);
  const home = PLACE_OF_HUB[DAL]!;
  return net.places.map((_, i) => i).find((i) => placeMiles(w, home, i) >= 40 && placeMiles(w, home, i) <= 80)!;
})();
const cash = (w: World, c: Company) => w.ledger.balance(companyAccount(c.id));
const fmt = (fd: number) => fd.toLocaleString("en-US");

/** Sets a company's cash to exactly `fd`: a grant up, a fine down. */
function setCash(w: World, c: Company, fd: number): void {
  const d = Math.round((fd - cash(w, c)) * 100) / 100;
  if (d > 0) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), d, "test");
  else if (d < 0) w.ledger.post(w.t, companyAccount(c.id), "sink:fines", -d, "test");
}

/** A carrier at Dallas with an idle crewed van, a person's unless `human` is false. */
function carrier(w: World, name: string, human = true, orders: StandingOrder[] = []): { c: Company; truck: Truck } {
  const c = formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders, freePath: false, human });
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  const truck = addTruck(w, c, "owned", "workhorse", "van");
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  return { c, truck };
}

function events(w: World): GameEvent[] {
  const out: GameEvent[] = [];
  w.listener = (e) => out.push(e);
  return out;
}

const notices = (seen: GameEvent[], companyId: number) => seen.flatMap((e) => (e.kind === "notice" && e.companyId === companyId ? [e.text] : []));

// --- A. A truck with a loan on it isn't leased out ------------------------------------------------------------------

/** A purchase loan of `fd` on the truck, as the lender writes one. */
function purchaseLoan(w: World, c: Company, truck: Truck, fd = 52_000, status: PurchaseLoan["status"] = "active"): PurchaseLoan {
  const loan: PurchaseLoan = { id: w.purchaseLoans.length + 1, borrowerId: c.id, orderId: 0, truckId: truck.id, originalFd: fd, principalFd: fd, weeklyRate: 0.004, termWeeks: 52, stakeFd: 0, missed: status === "defaulted" ? 2 : 0, status };
  w.purchaseLoans.push(loan);
  return loan;
}

/** An Equipment Finance loan of `fd` on the truck. */
function efLoan(w: World, c: Company, truck: Truck, fd = 20_000, status: Loan["status"] = "active"): Loan {
  const loan: Loan = { id: w.finance.loans.length + 1, borrowerId: c.id, truckId: truck.id, originalFd: fd, principalFd: fd, missed: 0, status };
  w.finance.loans.push(loan);
  w.finance.outstandingFd += fd;
  return loan;
}

const HELD = (truck: Truck) => `Truck ${truck.id} has a loan on it: the lender holds it until the loan is paid off.`;
const offer = (w: World, c: Company, truck: Truck) => applyAction(w, c.id, { type: "offer_lease", truckId: truck.id, weeklyFd: 500, minWeeks: 2 });
const take = (w: World, c: Company, offerId: number) => applyAction(w, c.id, { type: "take_lease", offerId });

/** A person's tractor leased out to another person's carrier at 500 FD a week, with no loan on it when it went. */
function leasedOut(cfg: EconomyConfig) {
  const w = world(cfg, 11);
  const lessor = carrier(w, "Lessor");
  const lessee = carrier(w, "Lessee");
  expect(offer(w, lessor.c, lessor.truck)).toEqual({ ok: true });
  expect(take(w, lessee.c, w.leaseOffers.length)).toEqual({ ok: true });
  expect(lessor.truck.companyId).toBe(lessee.c.id);
  return { w, lessor: lessor.c, lessee: lessee.c, truck: lessor.truck };
}

describe("the switches", () => {
  it("are off in the base config and on in the live levers, with a window of 84 days", () => {
    expect(economyConfig.equipmentFinance.lenderHoldsTruck).toBe(false);
    expect(economyConfig.contracts.releaseCountsRefused).toBe(false);
    expect(economyConfig.insolvency.capitalCallBack).toEqual({ enabled: false, callBackDays: 84 });
    expect(LIVE.equipmentFinance.lenderHoldsTruck).toBe(true);
    expect(LIVE.contracts.releaseCountsRefused).toBe(true);
    expect(LIVE.insolvency.capitalCallBack?.enabled).toBe(true);
    expect(LIVE.safety.maintenance.deferredAnyDay).toBe(true);
  });
});

describe("equipmentFinance.lenderHoldsTruck: leasing", () => {
  it("a truck with a purchase loan, active or in default, or an Equipment Finance loan is not offered for lease", () => {
    for (const make of [
      (w: World, c: Company, t: Truck) => purchaseLoan(w, c, t),
      (w: World, c: Company, t: Truck) => purchaseLoan(w, c, t, 52_000, "defaulted"),
      (w: World, c: Company, t: Truck) => efLoan(w, c, t),
      (w: World, c: Company, t: Truck) => efLoan(w, c, t, 20_000, "defaulted"),
    ]) {
      const w = world(ON);
      const { c, truck } = carrier(w, "Owner");
      make(w, c, truck);
      expect(offer(w, c, truck)).toEqual({ ok: false, reason: HELD(truck) });
      expect(w.leaseOffers).toHaveLength(0);
      expect(truck.status).toBe("idle");
    }
  });

  it("a truck whose loans are paid off or closed leases freely", () => {
    const w = world(ON);
    const { c, truck } = carrier(w, "Owner");
    purchaseLoan(w, c, truck, 52_000, "repaid");
    efLoan(w, c, truck, 20_000, "repaid");
    expect(offer(w, c, truck)).toEqual({ ok: true });
  });

  it("an offer whose tractor has a loan on it is closed when taken, and the take refused", () => {
    const w = world(ON);
    const lessor = carrier(w, "Lessor");
    const lessee = carrier(w, "Lessee");
    expect(offer(w, lessor.c, lessor.truck)).toEqual({ ok: true });
    purchaseLoan(w, lessor.c, lessor.truck); // a loan on it from before the rule
    expect(take(w, lessee.c, 1)).toEqual({ ok: false, reason: HELD(lessor.truck) });
    expect(w.leaseOffers[0]!.status).toBe("withdrawn");
    expect(lessor.truck.companyId).toBe(lessor.c.id);
    expect(take(w, lessee.c, 1)).toEqual({ ok: false, reason: "that offer is gone" });
  });

  it("off, and for a bot's truck: offered and taken with a loan on it, as before", () => {
    const w = world(HOLD_OFF);
    const { c, truck } = carrier(w, "Owner");
    purchaseLoan(w, c, truck);
    expect(offer(w, c, truck)).toEqual({ ok: true });
    const b = world(ON);
    const bot = carrier(b, "Bot", false);
    purchaseLoan(b, bot.c, bot.truck);
    expect(offer(b, bot.c, bot.truck)).toEqual({ ok: true });
  });
});

describe("equipmentFinance.lenderHoldsTruck: borrowing against a truck on lease or for sale", () => {
  const POOLS = applyLevers(ON, { "equipmentFinance.closedWithPools": false });
  const borrow = (w: World, c: Company, truck: Truck) => applyAction(w, c.id, { type: "borrow", truckId: truck.id, amountFd: 1_000 });
  const pool = (w: World) => w.ledger.post(w.t, "faucet:starting_grant", POOL_ACCOUNT, 1_000_000, "test");

  it("a truck on an open lease offer can't be borrowed against; withdrawn, it can", () => {
    const w = world(POOLS);
    pool(w);
    const { c, truck } = carrier(w, "Owner");
    expect(offer(w, c, truck)).toEqual({ ok: true });
    expect(borrow(w, c, truck)).toEqual({ ok: false, reason: `Truck ${truck.id} is offered for lease: it can't be borrowed against while the offer stands.` });
    expect(lendNowFd(w, c.id, truck)).toBe(0);
    expect(applyAction(w, c.id, { type: "withdraw_lease_offer", offerId: 1 })).toEqual({ ok: true });
    expect(borrow(w, c, truck)).toEqual({ ok: true });
  });

  it("a truck leased out can't be borrowed against by its owner, nor by its lessee", () => {
    const { w, lessor, lessee, truck } = leasedOut(POOLS);
    pool(w);
    expect(borrow(w, lessor, truck)).toEqual({ ok: false, reason: `Truck ${truck.id} is leased out: it can't be borrowed against until it comes back.` });
    expect(borrow(w, lessee, truck)).toEqual({ ok: false, reason: "only its owner can borrow against a leased truck" });
  });

  it("a truck listed for sale can't be borrowed against; withdrawn, it can", () => {
    const w = world(POOLS);
    pool(w);
    const { c, truck } = carrier(w, "Owner");
    expect(applyAction(w, c.id, { type: "list_truck", truckId: truck.id, askFd: 50_000, floorFd: 20_000, stepFd: 100 })).toEqual({ ok: true });
    expect(borrow(w, c, truck)).toEqual({ ok: false, reason: `Truck ${truck.id} is for sale: it can't be borrowed against while it's listed.` });
    expect(applyAction(w, c.id, { type: "withdraw_listing", listingId: w.listings.length })).toEqual({ ok: true });
    expect(borrow(w, c, truck)).toEqual({ ok: true });
  });

  it("off: the truck on offer is borrowed against, as before", () => {
    const w = world(applyLevers(POOLS, { "equipmentFinance.lenderHoldsTruck": false }));
    pool(w);
    const { c, truck } = carrier(w, "Owner");
    expect(offer(w, c, truck)).toEqual({ ok: true });
    expect(borrow(w, c, truck)).toEqual({ ok: true });
  });
});

describe("equipmentFinance.lenderHoldsTruck: the lender takes a leased-out truck in default back from the lessee", () => {
  function inDefault(cfg: EconomyConfig) {
    const x = leasedOut(cfg);
    const loan = purchaseLoan(x.w, x.lessor, x.truck, 52_000, "defaulted"); // from before the rule
    setCash(x.w, x.lessor, 0);
    const seen = events(x.w);
    x.w.t = 7 * DAY;
    return { ...x, loan, seen };
  }

  it("on the road the loan waits; idle at a hub the lease ends and the lender takes the truck as any other", () => {
    const { w, lessor, lessee, truck, loan, seen } = inDefault(ON);
    truck.status = "toPickup";
    weeklyPurchaseLoans(w);
    expect([loan.status, truck.companyId, truck.lessorId]).toEqual(["defaulted", lessee.id, lessor.id]);
    truck.status = "idle";
    weeklyPurchaseLoans(w);
    expect(loan.seized).toBe(true);
    expect(loan.status === "closed" || loan.status === "repaid").toBe(true);
    expect([truck.status, truck.companyId, truck.lessorId]).toEqual(["retired", 0, 0]);
    expect(w.purchaseLending.seized).toBe(1);
    expect(notices(seen, lessee.id)).toContain(`The lender took back Truck ${truck.id}, leased from Lessor, because its owner's loan is in default.`);
    expect(notices(seen, lessor.id).some((t) => t.startsWith(`The lender took Truck ${truck.id}`))).toBe(true);
  });

  it("off: the loan is closed as lost at once and the truck runs on in the lessee's fleet", () => {
    const { w, lessee, truck, loan } = inDefault(HOLD_OFF);
    weeklyPurchaseLoans(w);
    expect(loan.status).toBe("closed");
    expect(loan.seized).toBeUndefined();
    expect([truck.status, truck.companyId]).toEqual(["idle", lessee.id]);
  });
});

describe("equipmentFinance.lenderHoldsTruck: a leased-out tractor that leaves the game", () => {
  it("written off under its lessee: the payout goes to its owner and pays the owner's purchase loan", () => {
    const { w, lessor, lessee, truck } = leasedOut(ON);
    const loan = purchaseLoan(w, lessor, truck, 30_000);
    setCash(w, lessor, 0);
    const paid = writeOffRig(w, lessee, truck);
    expect(paid).toBeGreaterThan(30_000);
    expect(loan.status).toBe("repaid");
    expect(purchaseLoanOn(w, truck.id)).toBeUndefined();
    expect(cash(w, lessor)).toBeCloseTo(paid - 30_000, 2);
  });

  it("off: the loan stays open on a truck that is gone, the payout in the owner's hand", () => {
    const { w, lessor, lessee, truck } = leasedOut(HOLD_OFF);
    const loan = purchaseLoan(w, lessor, truck, 30_000);
    setCash(w, lessor, 0);
    const paid = writeOffRig(w, lessee, truck);
    expect(loan.status).toBe("active");
    expect(cash(w, lessor)).toBeCloseTo(paid, 2);
  });
});

describe("equipmentFinance.lenderHoldsTruck: selling, trading in and scrapping", () => {
  it("a listing's floor, net of the market's fee, must cover what the truck's loans owe", () => {
    const w = world(ON);
    const { c, truck } = carrier(w, "Owner");
    purchaseLoan(w, c, truck, 40_000);
    efLoan(w, c, truck, 10_000);
    const list = (floorFd: number) => applyAction(w, c.id, { type: "list_truck", truckId: truck.id, askFd: floorFd, floorFd, stepFd: 100 });
    expect(list(52_000)).toEqual({ ok: false, reason: `The floor, after the market's 5% fee, must cover the 50,000 FD owed on Truck ${truck.id}'s loans.` });
    expect(truck.status).toBe("idle");
    expect(loanFloorFd(w, c.id, truck)).toBe(52_631.58); // 50,000 over 0.95, up to the cent
    expect(list(52_631.57).ok).toBe(false);
    expect(list(52_631.58)).toEqual({ ok: true });
  });

  it("the lowest floor is 0 with no loan on it, for a bot, in a wind-up and off", () => {
    const at = (cfg: EconomyConfig, human = true, fd = 40_000) => {
      const w = world(cfg);
      const { c, truck } = carrier(w, "Owner", human);
      if (fd > 0) purchaseLoan(w, c, truck, fd);
      return { w, c, truck };
    };
    const none = at(ON, true, 0);
    const bot = at(ON, false);
    const off = at(HOLD_OFF);
    const wound = at(ON);
    wound.c.liquidatingSince = 0;
    for (const x of [none, bot, off, wound]) expect(loanFloorFd(x.w, x.c.id, x.truck)).toBe(0);
  });

  it("a trade-in's offer must cover what the truck's loans owe", () => {
    const w = world(ON);
    const owner = carrier(w, "Dealer");
    expect(applyAction(w, owner.c.id, { type: "buy_business", kind: "dealership", hubId: "DAL" }).ok).toBe(true);
    const b = w.businesses.find((x) => x.kind === "dealership")!;
    const { c, truck } = carrier(w, "Owner");
    const offerFd = truckValue(w, truck) * ON.businesses.kinds.dealership.tradeInShare;
    const owed = Math.ceil(offerFd) + 1_000;
    purchaseLoan(w, c, truck, owed);
    const r = applyAction(w, c.id, { type: "trade_in", truckId: truck.id, dealershipId: b.id });
    expect(tradeInLoanBlock(w, c.id, truck, offerFd)).toBe((r as { reason: string }).reason);
    expect(tradeInLoanBlock(w, c.id, truck, owed)).toBeNull();
    expect(r).toEqual({ ok: false, reason: `The trade-in offer, ${fmt(Math.floor(offerFd + 0.005))} FD, doesn't cover the ${fmt(owed)} FD owed on Truck ${truck.id}'s loans.` });
    expect(truck.companyId).toBe(c.id);
    // Off, the trade goes through: the purchase loan closes from the seller's cash.
    const o = world(HOLD_OFF);
    const od = carrier(o, "Dealer");
    expect(applyAction(o, od.c.id, { type: "buy_business", kind: "dealership", hubId: "DAL" }).ok).toBe(true);
    const ob = o.businesses.find((x) => x.kind === "dealership")!;
    const s = carrier(o, "Owner");
    purchaseLoan(o, s.c, s.truck, owed);
    expect(applyAction(o, s.c.id, { type: "trade_in", truckId: s.truck.id, dealershipId: ob.id })).toEqual({ ok: true });
  });

  it("its owner may not scrap a truck with a loan on it", () => {
    const w = world(ON);
    const { c, truck } = carrier(w, "Owner");
    purchaseLoan(w, c, truck);
    expect(applyAction(w, c.id, { type: "scrap_truck", truckId: truck.id })).toEqual({ ok: false, reason: HELD(truck) });
    expect(truck.status).toBe("idle");
  });

  it("a tractor scrapped at the end of its life: the scrap pays its purchase loan before any is written off", () => {
    const run = (cfg: EconomyConfig) => {
      const w = world(cfg);
      const { c, truck } = carrier(w, "Owner");
      const loan = purchaseLoan(w, c, truck, 52_000);
      setCash(w, c, 0);
      const scrap = tractorScrapFd(w, truck);
      const written = w.purchaseLending.writtenOffFd;
      scrapOwnedTractor(w, c, truck);
      return { scrap, cash: cash(w, c), writtenOffFd: w.purchaseLending.writtenOffFd - written, loan };
    };
    const on = run(ON);
    const off = run(HOLD_OFF);
    expect(on.scrap).toBeGreaterThan(0);
    expect(on.cash).toBeCloseTo(0, 2);
    expect(on.writtenOffFd).toBeCloseTo(52_000 - on.scrap, 2);
    expect(off.cash).toBeCloseTo(off.scrap, 2);
    expect(off.writtenOffFd).toBeCloseTo(52_000, 2);
  });

  it("an Equipment Finance loan on a tractor scrapped at the end of its life is paid from the owner's cash, the scrap in it", () => {
    const run = (cfg: EconomyConfig) => {
      const w = world(cfg);
      const { c, truck } = carrier(w, "Owner");
      const loan = efLoan(w, c, truck, 20_000);
      setCash(w, c, 10_000);
      const scrap = tractorScrapFd(w, truck);
      const written = w.finance.writtenOffFd;
      scrapOwnedTractor(w, c, truck);
      return { scrap, cash: cash(w, c), writtenOffFd: w.finance.writtenOffFd - written, loan };
    };
    const on = run(ON);
    const off = run(HOLD_OFF);
    expect(on.cash).toBeCloseTo(Math.max(0, 10_000 + on.scrap - 20_000), 2);
    expect(on.writtenOffFd).toBeCloseTo(Math.max(0, 20_000 - 10_000 - on.scrap), 2);
    expect(off.cash).toBeCloseTo(10_000, 2);
    expect(off.writtenOffFd).toBeCloseTo(20_000 - off.scrap, 2);
  });

  it("each of these refused, the truck stays in the fleet and its loans stay open", () => {
    const w = world(ON);
    const dealer = carrier(w, "Dealer");
    expect(applyAction(w, dealer.c.id, { type: "buy_business", kind: "dealership", hubId: "DAL" }).ok).toBe(true);
    const b = w.businesses.find((x) => x.kind === "dealership")!;
    const other = carrier(w, "Other");
    const { c, truck } = carrier(w, "Owner");
    const value = truckValue(w, truck);
    const loan = purchaseLoan(w, c, truck, Math.ceil(value));
    const ef = efLoan(w, c, truck, 5_000);
    const tries = [
      offer(w, c, truck),
      applyAction(w, c.id, { type: "list_truck", truckId: truck.id, askFd: value, floorFd: value * 0.5, stepFd: 100 }),
      applyAction(w, c.id, { type: "trade_in", truckId: truck.id, dealershipId: b.id }),
      applyAction(w, c.id, { type: "scrap_truck", truckId: truck.id }),
    ];
    expect(tries.every((r) => !r.ok)).toBe(true);
    expect(take(w, other.c, 1)).toEqual({ ok: false, reason: "no such offer" });
    expect([truck.companyId, truck.status, truck.lessorId]).toEqual([c.id, "idle", 0]);
    expect([loan.status, loan.principalFd, ef.status, ef.principalFd]).toEqual(["active", Math.ceil(value), "active", 5_000]);
    expect(w.listings.filter((l) => l.status === "open")).toHaveLength(0);
  });
});

describe("equipmentFinance.lenderHoldsTruck: what a truck brings pays its loan first", () => {
  /** A company 15,000 under zero, its truck on a purchase loan of 40,000 with a stake of 4,000. */
  function short(cfg: EconomyConfig, fd = 40_000) {
    const w = world(cfg);
    const { c, truck } = carrier(w, "Owner");
    const loan = purchaseLoan(w, c, truck, fd);
    w.ledger.post(w.t, "faucet:starting_grant", loanStakeAccount(loan.id), 4_000, "test");
    return { w, c, truck, loan, written: () => w.purchaseLending.writtenOffFd };
  }

  it("a sale by a company under zero: the loan is paid in full from the sale, and the company still owes what it owed", () => {
    const run = (cfg: EconomyConfig) => {
      const x = short(cfg);
      const buyer = carrier(x.w, "Buyer");
      expect(applyAction(x.w, x.c.id, { type: "list_truck", truckId: x.truck.id, askFd: 50_000, floorFd: 50_000, stepFd: 100 })).toEqual({ ok: true });
      setCash(x.w, x.c, -15_000);
      expect(applyAction(x.w, buyer.c.id, { type: "buy_listing", listingId: x.w.listings.length })).toEqual({ ok: true });
      return { ...x, cash: cash(x.w, x.c) };
    };
    const net47 = 50_000 * (1 - ON.usedMarket.feePct);
    const settled = net47 * (1 - ON.token.settlementFee.share);
    const on = run(ON);
    expect([on.loan.status, on.written()]).toEqual(["repaid", 0]);
    expect(on.cash).toBeCloseTo(-15_000 + settled - 40_000 + 4_000, 2); // the stake back
    const off = run(HOLD_OFF);
    expect(off.loan.status).toBe("closed");
    expect(off.written()).toBeCloseTo(40_000 - 4_000 - (settled - 15_000), 2);
    expect(off.cash).toBeCloseTo(0, 2);
  });

  it("so do a trade-in, the scrap at the end of its life and the insurer's payout", () => {
    const trade = short(ON, 10_000);
    const dealer = carrier(trade.w, "Dealer");
    expect(applyAction(trade.w, dealer.c.id, { type: "buy_business", kind: "dealership", hubId: "DAL" }).ok).toBe(true);
    const b = trade.w.businesses.find((x) => x.kind === "dealership")!;
    setCash(trade.w, trade.c, -200_000);
    expect(applyAction(trade.w, trade.c.id, { type: "trade_in", truckId: trade.truck.id, dealershipId: b.id })).toEqual({ ok: true });
    expect([trade.loan.status, trade.written()]).toEqual(["repaid", 0]);

    const wreck = short(ON, 30_000);
    setCash(wreck.w, wreck.c, -200_000);
    expect(writeOffRig(wreck.w, wreck.c, wreck.truck)).toBeGreaterThan(30_000);
    expect([wreck.loan.status, wreck.written()]).toEqual(["repaid", 0]);

    const worn = short(ON);
    const ef = efLoan(worn.w, worn.c, worn.truck, 20_000);
    setCash(worn.w, worn.c, -15_000);
    const scrap = tractorScrapFd(worn.w, worn.truck);
    expect(scrap).toBeLessThan(36_000);
    scrapOwnedTractor(worn.w, worn.c, worn.truck);
    expect(worn.written()).toBeCloseTo(40_000 - scrap - 4_000, 2); // the scrap, then the stake
    expect([ef.status, worn.w.finance.writtenOffFd]).toEqual(["closed", 20_000]); // nothing of the scrap left for it
    expect(cash(worn.w, worn.c)).toBeCloseTo(-15_000, 2); // the scrap in and out: what it owed before, it owes still
  });
});

describe("equipmentFinance.lenderHoldsTruck: a purchase loan paid off before its term ends", () => {
  function owing(cfg: EconomyConfig, human = true) {
    const w = world(cfg);
    const { c, truck } = carrier(w, "Owner", human);
    const loan = purchaseLoan(w, c, truck, 40_000);
    w.ledger.post(w.t, "faucet:starting_grant", loanStakeAccount(loan.id), 4_000, "test");
    return { w, c, truck, loan, pay: () => applyAction(w, c.id, { type: "pay_off_loan", loanId: loan.id }) };
  }

  it("takes its balance and a week's interest from cash, gives the stake back and frees the truck", () => {
    const { w, c, truck, loan, pay } = owing(ON);
    const cost = payOffCost(w, loan);
    expect([cost.balanceFd, cost.interestFd, cost.stakeFd]).toEqual([40_000, 40_000 * 0.004, 4_000]);
    expect(cost.dueFd).toBeCloseTo(40_000 + cost.interestFd + cost.premiumFd, 8);
    expect(offer(w, c, truck)).toEqual({ ok: false, reason: HELD(truck) });
    const before = cash(w, c);
    const interest = w.purchaseLending.interestFd;
    expect(pay()).toEqual({ ok: true });
    expect(cash(w, c)).toBeCloseTo(before - cost.dueFd + 4_000, 2);
    expect(w.purchaseLending.interestFd - interest).toBeCloseTo(cost.interestFd + cost.premiumFd, 2);
    expect([loan.status, loan.principalFd, w.ledger.balance(loanStakeAccount(loan.id))]).toEqual(["repaid", 0, 0]);
    expect(offer(w, c, truck)).toEqual({ ok: true });
    expect(pay()).toEqual({ ok: false, reason: "no such loan" });
    expect(() => w.ledger.assertBalanced()).not.toThrow();
  });

  it("refused short of the sum, in default, before the truck is delivered, in a wind-up, for another company, a bot, and off", () => {
    const a = owing(ON);
    const due = Math.ceil(payOffCost(a.w, a.loan).dueFd);
    setCash(a.w, a.c, due - 1);
    const short = Math.ceil(payOffCost(a.w, a.loan).dueFd); // the risk premium reads the books as they stand
    expect(a.pay()).toEqual({ ok: false, reason: `Paying off this loan costs ${fmt(short)} FD: its balance plus a week's interest. You have ${fmt(due - 1)} FD in cash.` });
    setCash(a.w, a.c, 400_000);
    expect(applyAction(a.w, carrier(a.w, "Other").c.id, { type: "pay_off_loan", loanId: a.loan.id })).toEqual({ ok: false, reason: "no such loan" });
    a.loan.status = "defaulted";
    expect(a.pay()).toEqual({ ok: false, reason: "the loan is in default: restore it first" });
    a.loan.status = "active";
    a.loan.truckId = 0;
    expect(a.pay()).toEqual({ ok: false, reason: "its truck isn't delivered yet" });
    a.loan.truckId = a.truck.id;
    startLiquidation(a.w, a.c);
    expect(a.pay()).toEqual({ ok: false, reason: "the company is being liquidated" });
    for (const x of [owing(ON, false), owing(HOLD_OFF)]) expect(x.pay()).toEqual({ ok: false, reason: "the lender takes a loan's payments weekly" });
  });

  it("a carrier whose authority is revoked may still pay its loan off", () => {
    const { c, loan, pay } = owing(ON);
    c.authority.status = "revoked";
    expect(pay()).toEqual({ ok: true });
    expect(loan.status).toBe("repaid");
  });
});

// --- B. An accepted tender released before pickup counts as refused ------------------------------------------------

/** An open van load on the Dallas lane picked up in TOWN, Book now 3.50 under a 4.00 ceiling, posted by no broker. */
function load(w: World, over: Partial<Load> = {}): Load {
  const l: Load = {
    id: w.nextLoadId++, laneId: lane.id, origin: lane.origin, dest: lane.dest, miles: lane.miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 4, spotShipperRate: 4, refRate: 3, ceiling: 4, bookNow: 3.5,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: DRY, originPlace: TOWN, destPlace: PLACE_OF_HUB[lane.dest]!, appointmentT: 1e12, slotT: 0, routeHours: lane.miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...over,
  };
  w.loads.set(l.id, l);
  return l;
}

const RATE = 3.0;
const A = ON.contracts.acceptanceAdjust;

/** A person's carrier with a direct contract at 3.00/mi, acceptance 0.5 on both, a stake of `stakeFd`, and its tender accepted and booked. */
function accepted(cfg: EconomyConfig, stakeFd = 5_000, human = true, over: Partial<Load> = {}) {
  const w = world(cfg, 23);
  const { c, truck } = carrier(w, "Hauler", human);
  c.tenderAcceptance = 0.5;
  const k: Contract = {
    id: w.nextContractId++, carrierId: c.id, origin: lane.origin, dest: lane.dest, laneId: lane.id, equipment: "van",
    originPlace: TOWN, destPlace: PLACE_OF_HUB[lane.dest]!, ratePerMile: RATE, loadsPerWeek: 2,
    startDay: 0, endDay: 91, offerExpiresDay: 0, tendered: 0, accepted: 0, acceptance: 0.5, cut: false, status: "active", stakeFd,
  };
  w.contracts.push(k);
  if (stakeFd > 0) w.ledger.post(w.t, "faucet:starting_grant", contractStakeAccount(k.id), stakeFd, "test");
  const l = load(w, { contractId: k.id, tenderedTo: c.id, tenderUntil: w.t + 12 * 60, ...over });
  expect(applyAction(w, c.id, { type: "accept_tender", truckId: truck.id, loadId: l.id })).toEqual({ ok: true });
  expect([l.status, l.carrierId, l.clearedRate]).toEqual(["assigned", c.id, RATE]);
  const seen = events(w);
  return { w, c, truck, k, l, seen };
}

const stake = (w: World, k: Contract) => w.ledger.balance(contractStakeAccount(k.id));
const release = (w: World, c: Company, l: Load) => applyAction(w, c.id, { type: "release_load", loadId: l.id });

describe("contracts.releaseCountsRefused: an accepted tender released before pickup", () => {
  it("counts as the tender refused: one acceptance less, both acceptances down by the acceptance's weight", () => {
    const { w, c, k, l } = accepted(ON);
    expect(l.tenderTaken).toBe(true);
    expect([k.tendered, k.accepted, k.acceptance, c.tenderAcceptance]).toEqual([1, 1, 0.5 * (1 - A) + A, 0.5 * (1 - A) + A]);
    expect(release(w, c, l)).toEqual({ ok: true });
    expect(k.tendered).toBe(1);
    expect(k.accepted).toBe(0);
    expect(k.acceptance).toBeCloseTo(0.5 * (1 - A), 12); // as if refused in place of the acceptance
    expect(c.tenderAcceptance).toBeCloseTo(0.5 * (1 - A), 12);
    expect(l.tenderTaken).toBeUndefined();
  });

  it("the stake pays the shipper what a refusal's slash would, less the cancel claim already charged", () => {
    const { w, c, k, l, seen } = accepted(ON);
    const before = stake(w, k);
    const cashBefore = cash(w, c);
    release(w, c, l);
    const claim = ON.windows!.cancelClaimShare.early * RATE * lane.miles;
    const slash = (3.5 - RATE + ON.contracts.direct.failFee * RATE) * lane.miles - claim;
    expect(cashBefore - cash(w, c)).toBeCloseTo(claim, 2);
    expect(before - stake(w, k)).toBeCloseTo(slash, 2);
    expect(k.stakeFd).toBeCloseTo(5_000 - slash, 2);
    expect(k.status).toBe("active");
    expect(notices(seen, c.id)).toContain(`Load #${l.id}, a tender you accepted, was released before pickup: it counts as a refused tender, and you lose ${fmt(Math.round(slash))} FD of the performance stake for good.`);
  });

  it("the page's reader says what a release does, and the release does it; null where it counts nothing", () => {
    const { w, c, k, l } = accepted(ON);
    const claim = ON.windows!.cancelClaimShare.early * RATE * lane.miles;
    const cost = tenderReleaseCost(w, c, l, claim)!;
    release(w, c, l);
    expect(5_000 - stake(w, k)).toBeCloseTo(cost.slashFd, 2);
    expect(k.acceptance).toBeCloseTo(cost.acceptance, 12);
    expect([cost.ends, k.status]).toEqual([false, "active"]);
    expect(tenderReleaseCost(w, c, l, claim)).toBeNull(); // released: the mark is gone
    const asked = accepted(ON);
    asked.l.releaseAsk = { truckId: asked.truck.id, fd: 100, t: asked.w.t };
    expect(tenderReleaseCost(asked.w, asked.c, asked.l, 100)).toBeNull();
    for (const x of [accepted(RELEASE_OFF), accepted(ON, 5_000, false)]) expect(tenderReleaseCost(x.w, x.c, x.l, 100)).toBeNull();
  });

  it("a stake the slash spends ends the contract, as a refusal's does", () => {
    const { w, c, k, l, seen } = accepted(ON, 100);
    expect(tenderReleaseCost(w, c, l, 0)).toMatchObject({ slashFd: 100, ends: true });
    release(w, c, l);
    expect(stake(w, k)).toBe(0);
    expect(k.status).toBe("ended");
    expect(notices(seen, c.id).some((t) => t.startsWith("The shipper pulled your"))).toBe(true);
  });

  it("a claim larger than the slash takes nothing from the stake; the tender still counts as refused", () => {
    // Book now at the contract rate: the slash is the fail fee alone, 0.30/mi, under a no-show's claim of 0.75/mi.
    const { w, c, k, l } = accepted(ON, 5_000, true, { bookNow: RATE });
    noShow(w, l);
    expect(stake(w, k)).toBe(5_000);
    expect([k.accepted, c.tenderAcceptance]).toEqual([0, expect.closeTo(0.5 * (1 - A), 12)]);
    expect(l.tenderTaken).toBeUndefined();
  });

  it("a no-show counts too, its own claim taken off the slash", () => {
    const { w, c, k, l } = accepted(ON);
    noShow(w, l);
    const claim = ON.windows!.noShowClaimShare * RATE * lane.miles;
    const owed = (3.5 - RATE + ON.contracts.direct.failFee * RATE) * lane.miles;
    expect(5_000 - stake(w, k)).toBeCloseTo(Math.max(0, owed - claim), 2);
    expect(k.accepted).toBe(0);
  });

  it("a release a breakdown forced, or one answering the breakdown's ask, leaves the tender accepted", () => {
    const forced = accepted(ON);
    expect(releaseLoad(forced.w, forced.c, forced.l, true)).toBeNull();
    expect([forced.k.accepted, stake(forced.w, forced.k)]).toEqual([1, 5_000]);
    expect(forced.l.tenderTaken).toBeUndefined();
    const asked = accepted(ON);
    asked.l.releaseAsk = { truckId: asked.truck.id, fd: 100, t: asked.w.t };
    expect(release(asked.w, asked.c, asked.l)).toEqual({ ok: true });
    expect([asked.k.accepted, stake(asked.w, asked.k)]).toEqual([1, 5_000]);
    // The ask unanswered at the close: a no-show, its claim and its mark, and the tender left accepted.
    const unanswered = accepted(ON);
    unanswered.l.releaseAsk = { truckId: unanswered.truck.id, fd: 100, t: unanswered.w.t };
    noShow(unanswered.w, unanswered.l);
    expect([unanswered.k.accepted, stake(unanswered.w, unanswered.k), unanswered.c.failed]).toEqual([1, 5_000, 1]);
  });

  it("released at the dock before the load is ready counts too", () => {
    const { w, c, truck, k, l } = accepted(ON, 5_000, true, { readyT: 18 * 60 });
    for (let h = 0; h < 12 && truck.status !== "loading"; h++) stepHour(w);
    expect([truck.status, l.status, l.tenderTaken]).toEqual(["loading", "inTransit", true]);
    expect(w.t).toBeLessThan(18 * 60);
    expect(release(w, c, l)).toEqual({ ok: true });
    expect(k.accepted).toBe(0);
    expect(stake(w, k)).toBeLessThan(5_000);
    expect(l.tenderTaken).toBeUndefined();
  });

  it("once per load: released, booked again by another carrier and released, nothing more is counted", () => {
    const { w, c, k, l } = accepted(ON);
    release(w, c, l);
    const after = [k.accepted, k.acceptance, stake(w, k)];
    const other = carrier(w, "Other");
    expect(applyAction(w, other.c.id, { type: "book_load", truckId: other.truck.id, loadId: l.id }).ok).toBe(true);
    expect(l.tenderTaken).toBeUndefined();
    release(w, other.c, l);
    expect([k.accepted, k.acceptance, stake(w, k)]).toEqual(after);
  });

  it("loaded, the mark is gone", () => {
    const { w, truck, l } = accepted(ON);
    for (let h = 0; h < 24 && truck.status !== "loaded"; h++) stepHour(w);
    expect([truck.status, l.status]).toEqual(["loaded", "inTransit"]);
    expect(l.tenderTaken).toBeUndefined();
  });

  it("off, and for a bot: the claim alone, the acceptance kept", () => {
    for (const x of [accepted(RELEASE_OFF), accepted(ON, 5_000, false)]) {
      expect(x.l.tenderTaken).toBeUndefined();
      expect(release(x.w, x.c, x.l)).toEqual({ ok: true });
      expect([x.k.accepted, stake(x.w, x.k)]).toEqual([1, 5_000]);
    }
  });
});

// --- C. Deferred maintenance is marked when it is switched ---------------------------------------------------------

describe("safety.maintenance.deferredAnyDay: the week is marked at the switch to deferred", () => {
  /** A carrier whose idle truck has two defects, on deferred maintenance only from 10:00 to 11:00 of day 2. */
  function hour(cfg: EconomyConfig, human = true) {
    const w = world(cfg, 41);
    const { c, truck } = carrier(w, "Shop", human);
    truck.defects = 2;
    const policy = (maintenance: "full" | "deferred") => expect(applyAction(w, c.id, { type: "set_compliance", policy: { hos: "legal", speed: "legal", maintenance } })).toEqual({ ok: true });
    let marked: true | undefined;
    for (let h = 0; h < 7 * 24; h++) {
      if (w.t === 2 * DAY + 10 * 60) policy("deferred");
      if (w.t === 2 * DAY + 11 * 60) {
        policy("full");
        marked = c.deferredThisWeek;
      }
      stepHour(w);
    }
    expect(w.t).toBe(7 * DAY);
    return { records: c.safety.hidden.filter((x) => x.kind === "maintenance"), marked, c, truck };
  }

  it("an hour on deferred in the middle of a day puts the week's skipped maintenance on the records", () => {
    const { records, marked, c, truck } = hour(ON);
    expect(marked).toBe(true);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ kind: "maintenance", truckId: truck.id, day: 7 });
    expect(c.deferredThisWeek).toBeUndefined();
  });

  it("off, and for a bot: no day closed on it, nothing recorded", () => {
    for (const x of [hour(DEFER_OFF), hour(ON, false)]) {
      expect(x.marked).toBeUndefined();
      expect(x.records).toHaveLength(0);
    }
  });

  it("a switch from deferred right after the weekly check marks nothing: the new week is all on full", () => {
    const w = world(ON, 41);
    const { c, truck } = carrier(w, "Shop");
    truck.defects = 2;
    const policy = (maintenance: "full" | "deferred") => expect(applyAction(w, c.id, { type: "set_compliance", policy: { hos: "legal", speed: "legal", maintenance } })).toEqual({ ok: true });
    policy("deferred");
    for (let h = 0; h < 7 * 24; h++) stepHour(w);
    expect(c.safety.hidden.filter((x) => x.kind === "maintenance")).toHaveLength(1);
    policy("full");
    expect(c.deferredThisWeek).toBeUndefined();
    truck.defects = 2;
    for (let h = 0; h < 7 * 24; h++) stepHour(w);
    expect(c.safety.hidden.filter((x) => x.kind === "maintenance")).toHaveLength(1);
  });

  it("a policy order that leaves maintenance as it was marks nothing", () => {
    const w = world(ON, 41);
    const { c } = carrier(w, "Shop");
    expect(applyAction(w, c.id, { type: "set_compliance", policy: { hos: "legal", speed: "legal", maintenance: "full" } })).toEqual({ ok: true });
    expect(c.deferredThisWeek).toBeUndefined();
  });
});

// --- D. At the restart, capital moved to the owner's other company is called back first -----------------------------

const bond = ON.token.staking.roles.broker;
const licence = ON.permits.brokerLicenseRenewalFd;
const CAPITAL = bond + licence + 20_000;
const fee = ON.brokerage.transferFeePct;

/** A person's carrier with its brokerage formed on day 0 (the bond, the licence and 20,000 of float). */
function pair(cfg: EconomyConfig, human = true) {
  const w = world(cfg, 31);
  const c = formCompany(w, { name: "Owner Freight", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human });
  c.authority.since -= 400;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  expect(applyAction(w, c.id, { type: "form_brokerage", name: "Owner Brokerage", capitalFd: CAPITAL })).toEqual({ ok: true });
  const b = partnerOf(w, c)!;
  b.tierGraceDay = null; // its cash may go home
  return { w, c, b };
}

const send = (w: World, from: Company, to: Company, fd: number) => expect(applyAction(w, from.id, { type: "transfer_capital", fd })).toEqual({ ok: true });
const at = (w: World, day: number) => (w.t = day * DAY);
const called = (seen: GameEvent[]) => seen.filter((e): e is Extract<GameEvent, { kind: "capitalCalledBack" }> => e.kind === "capitalCalledBack");
/** What the write-off faucet has posted so far (counted from the world's start, the ledger watched from `watch`). */
function watch(w: World): () => number {
  let fd = 0;
  const post = w.ledger.post.bind(w.ledger);
  w.ledger.post = (t, from, to, x, r, mode) => {
    if (from === "faucet:bankruptcy_writeoff") fd += x;
    return post(t, from, to, x, r, mode);
  };
  return () => Math.round(fd * 100) / 100;
}

/** The carrier's wind-up begins on `startDay` with its cash at −`owesFd`; it restarts 30 days later. */
function windUp(w: World, c: Company, startDay: number, owesFd: number) {
  at(w, startDay);
  setCash(w, c, -owesFd);
  startLiquidation(w, c);
  const seen = events(w);
  at(w, startDay + 30);
  const writeoff = watch(w);
  restart(w, c);
  return { seen, writtenOffFd: writeoff() };
}

describe("insolvency.capitalCallBack: the restart calls back capital moved to the owner's other company", () => {
  it("each transfer out is kept on its sender, its day and FD, the fee apart, the formation's included", () => {
    const { w, c, b } = pair(ON);
    at(w, 10);
    send(w, c, b, 30_000);
    at(w, 12);
    send(w, b, c, 4_000);
    expect(c.capitalSent).toEqual([{ day: 0, fd: CAPITAL }, { day: 10, fd: 30_000 }]);
    expect(b.capitalSent).toEqual([{ day: 12, fd: 4_000 }]);
    at(w, 100);
    send(w, c, b, 1_000);
    expect(c.capitalSent).toEqual([{ day: 100, fd: 1_000 }]); // the older ones past the window dropped
  });

  it("what the company owes is called back from the other company, up to what was moved there; the rest written off", () => {
    const { w, c, b } = pair(ON);
    at(w, 10);
    send(w, c, b, 30_000);
    const moved = CAPITAL + 30_000;
    const owes = moved + 5_000;
    const otherBefore = cash(w, b);
    const { seen, writtenOffFd } = windUp(w, c, 40, owes);
    expect(cash(w, b)).toBeCloseTo(otherBefore - moved, 2);
    expect(writtenOffFd).toBeCloseTo(5_000, 2);
    const ev = called(seen);
    expect(ev.map((e) => e.companyId)).toEqual([c.id, b.id]);
    expect(ev[0]).toEqual({ kind: "capitalCalledBack", companyId: c.id, woundUpId: c.id, otherId: b.id, calledFd: moved, writtenOffFd: 5_000 });
    expect(c.capitalSent).toBeUndefined();
    expect(b.capitalSent).toBeUndefined();
  });

  it("never more than the company owes, its cash back to zero and not above: none of it reaches a bill it held back", () => {
    const { w, c, b } = pair(ON);
    const creditor = carrier(w, "Creditor").c;
    at(w, 40);
    setCash(w, c, 0);
    expect(payCompany(w, c, creditor.id, 2_000, "test:bill")).toBe(0); // held back: cash −2,000, the bill in co:owed
    setCash(w, c, -3_000);
    startLiquidation(w, c);
    const seen = events(w);
    const otherBefore = cash(w, b);
    const creditorBefore = cash(w, creditor);
    at(w, 70);
    const writeoff = watch(w);
    restart(w, c);
    expect(called(seen)[0]!.calledFd).toBe(3_000);
    expect(cash(w, b)).toBeCloseTo(otherBefore - 3_000, 2);
    expect(cash(w, creditor)).toBe(creditorBefore); // the held-back bill was settled first, to sink:unpaid
    expect(seen.some((e) => e.kind === "owedLost" && e.companyId === creditor.id)).toBe(true);
    expect(writeoff()).toBe(0);
    expect(cash(w, c)).toBeCloseTo(0, 2);
  });

  it("the other company short of cash is taken under zero: it owes this", () => {
    const { w, c, b } = pair(ON);
    at(w, 10);
    send(w, c, b, 30_000);
    setCash(w, b, 1_000);
    windUp(w, c, 40, 50_000);
    expect(cash(w, b)).toBeCloseTo(1_000 - 50_000, 2);
  });

  it("money sent back the other way within the window reduces what can be called; transfers before the window are not called", () => {
    const { w, c, b } = pair(ON);
    at(w, 30);
    send(w, c, b, 30_000);
    at(w, 50);
    send(w, b, c, 10_000);
    const { seen, writtenOffFd } = windUp(w, c, 100, 100_000); // the window opens on day 16: the formation on day 0 is out
    expect(called(seen)[0]!.calledFd).toBe(20_000);
    expect(writtenOffFd).toBeCloseTo(80_000, 2);
  });

  it("a company that owes nothing at the restart has nothing called back, and neither company is told", () => {
    const { w, c, b } = pair(ON);
    const before = cash(w, b);
    const { seen, writtenOffFd } = windUp(w, c, 40, 0);
    expect([called(seen), writtenOffFd, cash(w, b)]).toEqual([[], 0, before]);
  });

  it("none when the other company is being wound up, when there is none, for a bot, and off", () => {
    const one = pair(ON);
    startLiquidation(one.w, one.b);
    const a = windUp(one.w, one.c, 40, 10_000);
    expect(called(a.seen)).toHaveLength(0);
    expect(a.writtenOffFd).toBeCloseTo(10_000, 2);

    const w = world(ON, 31);
    const alone = carrier(w, "Alone").c;
    const n = windUp(w, alone, 40, 10_000);
    expect(called(n.seen)).toHaveLength(0);
    expect(n.writtenOffFd).toBeCloseTo(10_000, 2);

    for (const x of [pair(ON, false), pair(CALL_OFF)]) {
      expect(x.c.capitalSent).toBeUndefined();
      const r = windUp(x.w, x.c, 40, 10_000);
      expect(called(r.seen)).toHaveLength(0);
      expect(r.writtenOffFd).toBeCloseTo(10_000, 2);
    }
  });

  it("the ledger is conserved through the call: what the other company pays is what the wound-up one receives", () => {
    const { w, c, b } = pair(ON);
    at(w, 10);
    send(w, c, b, 30_000);
    at(w, 40);
    setCash(w, c, -70_000);
    startLiquidation(w, c);
    at(w, 70);
    const writeoff = watch(w);
    const before = cash(w, c) + cash(w, b);
    restart(w, c);
    // The two companies' cash moves by the write-off alone: the call is a posting between them.
    expect(cash(w, c) + cash(w, b) - before).toBeCloseTo(writeoff(), 2);
    expect(cash(w, c)).toBeCloseTo(0, 2);
    expect(() => w.ledger.assertBalanced()).not.toThrow();
  });

  it("the page's reader: how much a transfer out today stands to be called back, and until which day", () => {
    const { w, c, b } = pair(ON);
    at(w, 20);
    send(w, b, c, 5_000);
    expect(capitalCallBackOf(w, c, 1_000)).toEqual({ calledFd: CAPITAL + 1_000 - 5_000, untilDay: 20 + 84 });
    at(w, 90); // the formation, on day 0, is out of the window
    expect(capitalCallBackOf(w, c, 1_000)).toEqual({ calledFd: 0, untilDay: 90 + 84 });
    expect(capitalCallBackOf(w, b)).toEqual({ calledFd: 5_000, untilDay: 90 + 84 }); // the brokerage's 5,000 back, on day 20
    expect(capitalCallBackOf(pair(CALL_OFF).w, pair(CALL_OFF).c)).toBeNull();
    const w2 = world(ON);
    const alone = carrier(w2, "Alone").c;
    expect(capitalCallBackOf(w2, alone)).toBeNull();
    expect(capitalCallBackOf(w2, alone, 60_000)).toEqual({ calledFd: 60_000, untilDay: 84 }); // the capital a brokerage would be formed with
    expect(fee).toBe(0.03);
  });

  it("the page's reader in a wind-up counts back from the day it began, as the restart's call does", () => {
    const { w, c, b } = pair(ON); // formed on day 0
    at(w, 80);
    setCash(w, c, -(CAPITAL + 1_000));
    startLiquidation(w, c);
    at(w, 108); // the formation is out of the window counted from today, and in it from the wind-up's first day
    expect(capitalCallBackOf(w, c)!.calledFd).toBe(CAPITAL);
    const before = cash(w, b);
    restart(w, c);
    expect(before - cash(w, b)).toBeCloseTo(CAPITAL, 2);
  });
});

// --- The checkpoint and the bots' world ------------------------------------------------------------------------------

describe("the checkpoint", () => {
  it("a world holding a tender's mark and a record of transfers goes through the checkpoint and steps on identically", () => {
    const make = () => {
      const x = accepted(ON);
      const c2 = formCompany(x.w, { name: "Owner Freight", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
      c2.authority.since -= 400;
      x.w.ledger.post(x.w.t, "faucet:starting_grant", companyAccount(c2.id), 400_000, "test");
      expect(applyAction(x.w, c2.id, { type: "form_brokerage", name: "Owner Brokerage", capitalFd: CAPITAL })).toEqual({ ok: true });
      x.w.listener = null;
      return { ...x, c2 };
    };
    const a = make();
    const b = make();
    const r = decodeWorld(encodeWorld(a.w), { cfg: a.w.cfg, net: a.w.net, feeds: a.w.feeds }).w;
    expect(r.loads.get(a.l.id)!.tenderTaken).toBe(true);
    expect(r.companies[a.c2.id - 1]!.capitalSent).toEqual([{ day: 0, fd: CAPITAL }]);
    expect(encodeWorld(r)).toBe(encodeWorld(b.w));
    for (const w of [r, b.w]) {
      expect(applyAction(w, a.c.id, { type: "release_load", loadId: a.l.id })).toEqual({ ok: true });
      setCash(w, w.companies[a.c2.id - 1]!, -50_000);
      startLiquidation(w, w.companies[a.c2.id - 1]!);
      restart(w, w.companies[a.c2.id - 1]!);
    }
    expect(r.contracts[0]!.accepted).toBe(0);
    for (let h = 0; h < 2 * 24; h++) {
      stepHour(r);
      stepHour(b.w);
    }
    expect(encodeWorld(r)).toBe(encodeWorld(b.w));
  });
});

describe("the bots' world does not move", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
  function botsWorld(cfg: EconomyConfig): string {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_215 });
    populate(w, { freeOwnerOperators: 16, fleets: 3, brokers: 3 });
    for (let h = 0; h < 10 * 24; h++) stepHour(w, ruleBotHook);
    const books = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating, c.orders, c.reputation, c.credit, c.tenderAcceptance]);
    return sha(JSON.stringify({ t: w.t, next: w.nextLoadId, books, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, staff: w.staff, rng: w.rng, loans: w.purchaseLoans, ef: w.finance.loans, contracts: w.contracts, offers: w.leaseOffers, accounts: [...w.ledger.accounts()] }));
  }

  it("a bots-only world on the live levers steps ten days the same with the three switches on and off", () => {
    const off = applyLevers(LIVE, { "equipmentFinance.lenderHoldsTruck": false, "contracts.releaseCountsRefused": false, "insolvency.capitalCallBack.enabled": false });
    expect(botsWorld(LIVE)).toBe(botsWorld(off));
  }, 300_000);
});

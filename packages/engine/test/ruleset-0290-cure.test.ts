import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, COMMODITIES, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  applyAction,
  companyAccount,
  createWorld,
  cureCost,
  decodeWorld,
  encodeWorld,
  formCompany,
  handBidFloorBlock,
  handBidFloorFd,
  holdsFd,
  inCureWeek,
  leaseTakeNeedFd,
  leaseTermLeftFd,
  maxLeaseRent,
  missedOwedFd,
  openBonusesOf,
  signOnBonus,
  stepHour,
  weeklyPurchaseLoans,
  type Company,
  type GameEvent,
  type Load,
  type PurchaseLoan,
  type Staff,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { askingPay, newStaff, seatDriver } from "../src/world.js";

/**
 * The next ruleset's engine, part 8. equipmentFinance.purchase.cure (purchaseLoans.ts weeklyPurchaseLoans, cureLoan), for
 * a person's company: a loan's missed payments keep what they left unpaid; the weekly check that defaults the loan takes no
 * truck and tells the company what restoring it costs and by which day; cure_loan, paid from cash by the day of the next
 * weekly check, restores the loan where every payment made on time would have left it, with a late fee and a late mark on
 * the credit record; not restored, the lender takes the truck from that check on. A bot's loans are unchanged. And five
 * figures the page reads, exported from the modules that check them.
 */
const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);

// The live levers (the switch on), no breakdowns, the unlock ladder off.
const ON: EconomyConfig = {
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
};
const CURE_OFF = applyLevers(ON, { "equipmentFinance.purchase.cure.enabled": false });

const DAL = net.hubs.findIndex((h) => h.id === "DAL");
const lane = net.lanes.find((l) => l.origin === DAL && l.miles > 300 && l.miles < 600)!;
const back = net.lanes.find((l) => l.origin === lane.dest && l.dest === DAL) ?? net.lanes.find((l) => l.origin === lane.dest)!;
const DRY = COMMODITIES.findIndex((c) => c.equipment === "van" && c.spoilHours === null);
const DAY = economyConfig.time.gameMinutesPerDay;

const world = (cfg: EconomyConfig, seed = 7): World => createWorld({ cfg, net, feeds: neutralFeeds, seed });
const cash = (w: World, c: Company) => w.ledger.balance(companyAccount(c.id));
const asked = (fd: number) => Math.ceil(fd - 0.005).toLocaleString("en-US");
const held = (fd: number) => Math.floor(Math.max(0, fd) + 0.005).toLocaleString("en-US");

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

/** An open van load on `on` (the Dallas lane unless given), Book now 2.00 under a 2.80 ceiling, posted by no broker. */
function load(w: World, over: Partial<Load> = {}, on = lane): Load {
  const l: Load = {
    id: w.nextLoadId++, laneId: on.id, origin: on.origin, dest: on.dest, miles: on.miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 3, spotShipperRate: 3, refRate: 2.5, ceiling: 2.8, bookNow: 2.0,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: DRY, originPlace: PLACE_OF_HUB[on.origin]!, destPlace: PLACE_OF_HUB[on.dest]!, appointmentT: 1e12, slotT: 0, routeHours: on.miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...over,
  };
  w.loads.set(l.id, l);
  return l;
}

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

const ORIGINAL = 52_000;
const RATE = 0.004;
const TERM = 52;

/** A carrier with a purchase loan on its idle truck (52,000 FD at 0.4% a week over 52 weeks) and no cash. */
function borrower(cfg: EconomyConfig, human = true, seed = 71) {
  const w = world(cfg, seed);
  const { c, truck } = carrier(w, human ? "Borrower" : "Bot", human);
  const loan: PurchaseLoan = { id: w.purchaseLoans.length + 1, borrowerId: c.id, orderId: 0, truckId: truck.id, originalFd: ORIGINAL, principalFd: ORIGINAL, weeklyRate: RATE, termWeeks: TERM, stakeFd: 0, missed: 0, status: "active" };
  w.purchaseLoans.push(loan);
  setCash(w, c, 0);
  const seen = events(w);
  return { w, c, truck, loan, seen };
}

/** The `n`th weekly check, at the minute it runs (the end of day 7n − 1), the clock set to it. */
function check(w: World, n: number): void {
  w.t = n * 7 * DAY;
  weeklyPurchaseLoans(w);
}

const cure = (w: World, c: Company, loan: PurchaseLoan) => applyAction(w, c.id, { type: "cure_loan", loanId: loan.id });
const defaulted = (seen: GameEvent[]) => seen.filter((e): e is Extract<GameEvent, { kind: "loanDefaulted" }> => e.kind === "loanDefaulted");

// Two missed weeks: 208 FD interest and 1,000 principal at the first; at the second, interest on the whole balance, the
// missed interest in it, and 1,000 principal.
const SECOND = (ORIGINAL + 208) * RATE;
const OWED = 208 + 1_000 + SECOND + 1_000;
const FEE = 0.05 * OWED;

describe("the switch", () => {
  it("is off in the base config, with a late fee of 5%, and on in the live levers", () => {
    expect(economyConfig.equipmentFinance.purchase.cure).toEqual({ enabled: false, lateFeeShare: 0.05 });
    expect(LIVE.equipmentFinance.purchase.cure?.enabled).toBe(true);
  });
});

describe("equipmentFinance.purchase.cure: the default", () => {
  it("a person's loan defaults with the truck idle: the truck is not taken, and the notice gives the sums and the day", () => {
    const { w, c, truck, loan, seen } = borrower(ON);
    check(w, 1);
    expect([loan.status, loan.missed]).toEqual(["active", 1]);
    expect(loan.missedOwed).toEqual({ interestFd: 208, premiumFd: 0, principalFd: 1_000 });
    expect(defaulted(seen)).toEqual([]);
    check(w, 2);
    expect([loan.status, loan.missed, loan.cureByDay]).toEqual(["defaulted", 2, 20]);
    expect(loan.missedOwed!.interestFd).toBeCloseTo(208 + SECOND, 9);
    expect(loan.missedOwed!.principalFd).toBe(2_000);
    expect(missedOwedFd(loan)).toBeCloseTo(OWED, 9);
    // The balance is what is owed in all, as without the switch: the missed interest added, the principal parts unpaid.
    expect(loan.principalFd).toBeCloseTo(ORIGINAL + 208 + SECOND, 9);
    expect([truck.status, truck.companyId, loan.seized]).toEqual(["idle", c.id, undefined]);
    expect(w.purchaseLending.defaults).toBe(1);
    const told = defaulted(seen);
    expect(told.length).toBe(1);
    expect(told[0]).toMatchObject({ companyId: c.id, loanId: loan.id, truckId: truck.id, byDay: 20 });
    expect(told[0]!.owedFd).toBeCloseTo(OWED, 9);
    expect(told[0]!.feeFd).toBeCloseTo(FEE, 9);
    expect(told[0]!.dueFd).toBeCloseTo(OWED + FEE, 9);
    expect(cureCost(w, loan).dueFd).toBeCloseTo(OWED + FEE, 9);
  });

  for (const [name, cfg] of [["on", ON], ["off", CURE_OFF]] as const) {
    it(`the switch ${name}: a loan that misses a week and then pays on time pays the same, and keeps nothing of the miss but its balance`, () => {
      const { w, c, loan } = borrower(cfg);
      check(w, 1);
      setCash(w, c, 5_000);
      check(w, 2);
      expect([loan.status, loan.missed, loan.missedOwed]).toEqual(["active", 0, undefined]);
      expect(cash(w, c)).toBeCloseTo(5_000 - SECOND - 1_000, 2);
      expect(loan.principalFd).toBeCloseTo(ORIGINAL + 208 - 1_000, 9);
    });
  }

  it("the day is the next weekly check's: inside the week up to that day's end, not from the check on", () => {
    const { w, loan } = borrower(ON);
    check(w, 1);
    check(w, 2);
    w.t = 21 * DAY - 1;
    expect(inCureWeek(w, loan)).toBe(true);
    w.t = 21 * DAY;
    expect(inCureWeek(w, loan)).toBe(false);
  });
});

describe("equipmentFinance.purchase.cure: restoring the loan", () => {
  function restored() {
    const b = borrower(ON);
    const { w, c, loan } = b;
    check(w, 1);
    check(w, 2);
    w.t = 17 * DAY;
    setCash(w, c, 3_000);
    const lateBefore = c.credit.lateFd;
    const onTimeBefore = c.credit.onTimeFd;
    const posts = postings(w);
    expect(cure(w, c, loan)).toEqual({ ok: true });
    return { ...b, posts, lateBefore, onTimeBefore };
  }

  it("paid in time: active with no misses, the balance where every payment on time would have left it", () => {
    const { w, c, loan, truck } = restored();
    expect([loan.status, loan.missed, loan.missedOwed, loan.cureByDay]).toEqual(["active", 0, undefined, undefined]);
    expect(loan.principalFd).toBeCloseTo(ORIGINAL - 2 * 1_000, 6);
    expect(cash(w, c)).toBeCloseTo(3_000 - OWED - FEE, 2);
    expect(truck.companyId).toBe(c.id);
    w.ledger.assertBalanced();
  });

  it("the interest, the principal and the fee go to their sinks, the fee charged once", () => {
    const { w, c, loan, posts } = restored();
    const to = (sink: string) => posts.filter((p) => p.to === sink && p.ref === `loan:${loan.id}`).reduce((s, p) => s + p.fd, 0);
    expect(to("sink:loan_interest")).toBeCloseTo(208 + SECOND + FEE, 2);
    expect(to("sink:loan_principal")).toBeCloseTo(2_000, 2);
    expect(to("sink:loan_risk")).toBe(0);
    expect(cure(w, c, loan)).toEqual({ ok: false, reason: "the loan isn't in default" });
    expect(to("sink:loan_interest")).toBeCloseTo(208 + SECOND + FEE, 2);
  });

  it("the credit record takes the payment as late", () => {
    const { c, lateBefore, onTimeBefore } = restored();
    expect(c.credit.lateFd - lateBefore).toBeCloseTo(OWED + FEE, 6);
    expect(c.credit.onTimeFd).toBe(onTimeBefore);
  });

  it("the next payment is due at the next weekly check as usual, and the truck stays", () => {
    const { w, c, loan, truck, seen } = restored();
    setCash(w, c, 5_000);
    check(w, 3);
    expect([loan.status, loan.missed]).toEqual(["active", 0]);
    expect(loan.principalFd).toBeCloseTo(ORIGINAL - 3 * 1_000, 6);
    expect(cash(w, c)).toBeCloseTo(5_000 - 50_000 * RATE - 1_000, 2);
    expect([truck.status, truck.companyId]).toEqual(["idle", c.id]);
    expect(defaulted(seen).length).toBe(1);
  });

  it("a risk premium missed goes to the risk sink when the loan is restored", () => {
    const { w, c, loan } = borrower(ON);
    check(w, 1);
    check(w, 2);
    loan.missedOwed!.premiumFd = 50;
    loan.principalFd += 50;
    setCash(w, c, 5_000);
    const posts = postings(w);
    expect(cure(w, c, loan)).toEqual({ ok: true });
    expect(posts.filter((p) => p.to === "sink:loan_risk").reduce((s, p) => s + p.fd, 0)).toBeCloseTo(50, 2);
    expect(loan.principalFd).toBeCloseTo(ORIGINAL - 2_000, 6);
  });

  it("a loan whose missed payments were its last is repaid when restored, its stake back", () => {
    const { w, c, loan } = borrower(ON);
    loan.principalFd = 1_500;
    w.ledger.post(w.t, "faucet:starting_grant", `co:loanstake:${loan.id}`, 300, "test");
    check(w, 1); // 6 interest, 1,000 principal
    check(w, 2); // 6.024 interest, and the 500 principal the first part leaves
    expect(loan.status).toBe("defaulted");
    setCash(w, c, 2_000);
    expect(cure(w, c, loan)).toEqual({ ok: true });
    expect([loan.status, loan.principalFd]).toEqual(["repaid", 0]);
    expect(cash(w, c)).toBeCloseTo(2_000 - 1.05 * 1_512.024 + 300, 1);
  });
});

describe("equipmentFinance.purchase.cure: the order refused", () => {
  it("when the company's cash is short: the sum and the cash held", () => {
    const { w, c, loan } = borrower(ON);
    check(w, 1);
    check(w, 2);
    setCash(w, c, 2_500);
    expect(cure(w, c, loan)).toEqual({ ok: false, reason: `Restoring this loan costs ${asked(OWED + FEE)} FD: what its missed payments left unpaid, plus the late fee. You have ${held(2_500)} FD in cash.` });
    expect([loan.status, loan.missed]).toEqual(["defaulted", 2]);
    expect(cash(w, c)).toBe(2_500);
  });

  it("when the loan isn't in default", () => {
    const { w, c, loan } = borrower(ON);
    check(w, 1);
    setCash(w, c, 5_000);
    expect(cure(w, c, loan)).toEqual({ ok: false, reason: "the loan isn't in default" });
    expect(loan.missed).toBe(1);
  });

  it("when it is another company's", () => {
    const { w, loan } = borrower(ON);
    check(w, 1);
    check(w, 2);
    const other = carrier(w, "Other").c;
    expect(cure(w, other, loan)).toEqual({ ok: false, reason: "no such loan" });
    expect(applyAction(w, other.id, { type: "cure_loan", loanId: 9_999 })).toEqual({ ok: false, reason: "no such loan" });
    expect(loan.status).toBe("defaulted");
  });

  it("after the day", () => {
    const { w, c, loan } = borrower(ON);
    check(w, 1);
    check(w, 2);
    setCash(w, c, 5_000);
    w.t = 21 * DAY;
    expect(cure(w, c, loan)).toEqual({ ok: false, reason: "the day to restore this loan, day 20, has passed" });
    expect(loan.status).toBe("defaulted");
  });

  it("in a wind-up", () => {
    const { w, c, loan } = borrower(ON);
    check(w, 1);
    check(w, 2);
    setCash(w, c, 5_000);
    c.liquidatingSince = 15;
    expect(cure(w, c, loan)).toEqual({ ok: false, reason: "the company is being liquidated" });
    expect(loan.status).toBe("defaulted");
  });

  it("a bad loan id", () => {
    const { w, c } = borrower(ON);
    expect(applyAction(w, c.id, { type: "cure_loan", loanId: -1 })).toEqual({ ok: false, reason: "bad loan id" });
    expect(applyAction(w, c.id, { type: "cure_loan", loanId: "1" as unknown as number })).toEqual({ ok: false, reason: "bad loan id" });
  });
});

describe("equipmentFinance.purchase.cure: the truck inside the week and after it", () => {
  /** Books `l` for the truck and steps the world until it is delivered. */
  function haul(w: World, c: Company, truck: Truck, l: Load): void {
    expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: l.id })).toEqual({ ok: true });
    for (let h = 0; h < 96 && w.loads.has(l.id); h++) stepHour(w);
    expect(w.loads.has(l.id)).toBe(false);
  }

  it("a delivery inside the week doesn't take the truck; after the day the check doesn't take it on the road, its delivery does", () => {
    const { w, c, truck, loan, seen } = borrower(ON, true, 53);
    check(w, 1);
    check(w, 2);
    setCash(w, c, 400_000);
    haul(w, c, truck, load(w));
    expect(w.t).toBeLessThan(21 * DAY);
    expect([truck.status, truck.companyId, loan.status]).toEqual(["idle", c.id, "defaulted"]);
    // Late on the day, a second load: the weekly check at the day's end finds the truck on the road.
    w.t = 20 * DAY + 20 * 60;
    const second = load(w, {}, back);
    expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: second.id })).toEqual({ ok: true });
    while (w.t < 21 * DAY) stepHour(w);
    expect(truck.companyId).toBe(c.id);
    expect(truck.status).not.toBe("idle");
    expect(loan.status).toBe("defaulted");
    for (let h = 0; h < 96 && w.loads.has(second.id); h++) stepHour(w);
    expect(w.loads.has(second.id)).toBe(false);
    expect([truck.status, truck.companyId, loan.seized]).toEqual(["retired", 0, true]);
    expect(seen.some((e) => e.kind === "notice" && e.text.startsWith(`The lender took Truck ${truck.id}`))).toBe(true);
  });

  it("after the day, the weekly check takes an idle truck", () => {
    const { w, c, truck, loan } = borrower(ON);
    check(w, 1);
    check(w, 2);
    expect(truck.companyId).toBe(c.id);
    check(w, 3);
    expect([truck.status, truck.companyId, loan.seized]).toEqual(["retired", 0, true]);
  });

  it("a loan that defaults again after being restored gets its week again", () => {
    const { w, c, truck, loan, seen } = borrower(ON);
    check(w, 1);
    check(w, 2);
    w.t = 15 * DAY;
    setCash(w, c, 3_000);
    expect(cure(w, c, loan)).toEqual({ ok: true });
    setCash(w, c, 0);
    check(w, 3);
    expect([loan.status, loan.missed]).toEqual(["active", 1]);
    check(w, 4);
    expect([loan.status, loan.missed, loan.cureByDay]).toEqual(["defaulted", 2, 34]);
    expect([truck.status, truck.companyId]).toEqual(["idle", c.id]);
    const again = defaulted(seen);
    expect(again.length).toBe(2);
    expect(again[1]!.owedFd).toBeCloseTo(200 + 1_000 + 50_200 * RATE + 1_000, 9);
    expect(again[1]!.byDay).toBe(34);
    setCash(w, c, 3_000);
    w.t = 34 * DAY;
    expect(cure(w, c, loan)).toEqual({ ok: true });
    expect(loan.principalFd).toBeCloseTo(ORIGINAL - 4 * 1_000, 6);
  });
});

describe("as before: a bot's loan, and the switch off", () => {
  for (const [name, cfg, human] of [["a bot's", ON, false], ["off, a person's", CURE_OFF, true]] as const) {
    it(`${name}: the check that defaults the loan takes the idle truck, with no notice of a week and nothing kept of the misses`, () => {
      const { w, c, truck, loan, seen } = borrower(cfg, human);
      check(w, 1);
      expect(loan.missedOwed).toBeUndefined();
      expect(loan.principalFd).toBeCloseTo(ORIGINAL + 208, 9);
      // The second week's interest runs on the whole balance, the missed interest in it.
      const owed = ORIGINAL + 208 + (ORIGINAL + 208) * RATE;
      check(w, 2);
      expect([truck.status, truck.companyId, loan.seized, loan.cureByDay, loan.missedOwed]).toEqual(["retired", 0, true, undefined, undefined]);
      expect(defaulted(seen)).toEqual([]);
      expect(seen.some((e) => e.kind === "notice" && e.text.startsWith(`The lender took Truck ${truck.id} after 2 missed payments. You still owed ${Math.round(owed).toLocaleString("en-US")} FD`))).toBe(true);
      setCash(w, c, 5_000);
      expect(cure(w, c, loan).ok).toBe(false);
    });
  }

  it("off: a person's cure_loan is refused", () => {
    const { w, c, loan } = borrower(CURE_OFF);
    loan.status = "defaulted";
    loan.missed = 2;
    setCash(w, c, 5_000);
    expect(cure(w, c, loan)).toEqual({ ok: false, reason: "the lender doesn't restore a loan in default" });
  });

  it("off: a person's truck on a defaulted loan with a day set is still taken at its delivery", () => {
    const { w, c, truck, loan } = borrower(CURE_OFF, true, 53);
    setCash(w, c, 400_000);
    loan.status = "defaulted";
    loan.missed = 2;
    loan.cureByDay = 30;
    expect(inCureWeek(w, loan)).toBe(false);
    const l = load(w);
    expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: l.id })).toEqual({ ok: true });
    for (let h = 0; h < 96 && w.loads.has(l.id); h++) stepHour(w);
    expect([truck.status, truck.companyId]).toEqual(["retired", 0]);
  });
});

describe("five figures the page reads", () => {
  it("the most a week's rent may be for a tractor offered for lease (offerLease)", () => {
    const w = world(ON);
    const { c } = carrier(w, "Lessor");
    const t = addTruck(w, c, "owned", "workhorse", "van");
    const { capFd, valueFd } = maxLeaseRent(w, t);
    expect(capFd).toBeCloseTo(ON.assets.playerLeases.maxWeeklyShareOfValue * valueFd, 9);
    const over = applyAction(w, c.id, { type: "offer_lease", truckId: t.id, weeklyFd: capFd + 0.01, minWeeks: 4 });
    expect(over).toEqual({ ok: false, reason: `The rent for this tractor can be at most ${held(capFd)} FD a week: ${Math.round(ON.assets.playerLeases.maxWeeklyShareOfValue * 10_000) / 100}% of its ${Math.round(valueFd).toLocaleString("en-US")} FD value.` });
    expect(applyAction(w, c.id, { type: "offer_lease", truckId: t.id, weeklyFd: capFd, minWeeks: 4 })).toEqual({ ok: true });
  });

  it("the rent taking an offer needs in hand (takeLease), and what is left of the minimum term (endPlayerLease)", () => {
    const w = world(ON);
    const lessor = carrier(w, "Lessor").c;
    const lessee = carrier(w, "Lessee").c;
    const t = addTruck(w, lessor, "owned", "workhorse", "van");
    expect(applyAction(w, lessor.id, { type: "offer_lease", truckId: t.id, weeklyFd: 500, minWeeks: 4 })).toEqual({ ok: true });
    const o = w.leaseOffers.at(-1)!;
    const need = leaseTakeNeedFd(w, o);
    expect(need).toBe(ON.assets.playerLeases.takeWeeks * 500);
    setCash(w, lessee, need - 1);
    expect(applyAction(w, lessee.id, { type: "take_lease", offerId: o.id })).toEqual({ ok: false, reason: `To take this lease, you need two weeks' rent in hand: ${asked(need)} FD. You have ${held(need - 1)} FD.` });
    setCash(w, lessee, need);
    expect(applyAction(w, lessee.id, { type: "take_lease", offerId: o.id })).toEqual({ ok: true });
    const today = Math.floor(w.t / DAY);
    expect(leaseTermLeftFd(t, today)).toBe(4 * 500);
    expect(leaseTermLeftFd(t, today + 8)).toBe(3 * 500);
    expect(leaseTermLeftFd(t, today + 14)).toBe(2 * 500);
    expect(leaseTermLeftFd(t, today + 27)).toBe(500);
    expect(leaseTermLeftFd(t, today + 28)).toBe(0);
    setCash(w, lessee, 10);
    const left = leaseTermLeftFd(t, today);
    expect(applyAction(w, lessee.id, { type: "return_lease", truckId: t.id })).toEqual({
      ok: false,
      reason: `Handing Truck ${t.id} back before day ${t.leaseMinUntilDay} costs the rent for the rest of its term, ${asked(left)} FD, and you have ${held(holdsFd(w, lessee.id))} FD. You can hand it back for free from day ${t.leaseMinUntilDay}.`,
    });
  });

  it("the sign-on bonuses of a company's other open poach offers (offerStaff)", () => {
    const w = world(ON);
    const e = carrier(w, "Employer").c;
    const p = carrier(w, "Poacher").c;
    e.autoStaff = false;
    const hire = (kind: Staff["kind"]) => {
      const s = newStaff(w, kind, 0.5, 0.5);
      expect(applyAction(w, e.id, { type: "offer_staff", staffId: s.id, pay: askingPay(w, s), truckId: 0 })).toEqual({ ok: true });
      return s;
    };
    const a = hire("dispatcher");
    const b = hire("salesRep");
    expect(openBonusesOf(w, p)).toBe(0);
    expect(applyAction(w, p.id, { type: "offer_staff", staffId: a.id, pay: a.pay * 1.2, truckId: 0 })).toEqual({ ok: true });
    const others = openBonusesOf(w, p, b);
    expect(others).toBeCloseTo(signOnBonus(w, a, a.pay * 1.2), 9);
    expect(openBonusesOf(w, p, a)).toBe(0);
    expect(openBonusesOf(w, p)).toBe(others);
    const bB = signOnBonus(w, b, b.pay * 1.2);
    setCash(w, p, Math.floor(bB));
    expect(applyAction(w, p.id, { type: "offer_staff", staffId: b.id, pay: b.pay * 1.2, truckId: 0 })).toEqual({
      ok: false,
      reason: `A sign-on bonus of ${asked(bB)} FD is due when ${b.name} moves, and your other open offers need ${asked(others)} FD more. You have ${held(holdsFd(w, p.id))} FD.`,
    });
  });

  it("the least a hand bid may be on a load (handBidFloorBlock), 0 with no floor", () => {
    const w = world(ON);
    const person = carrier(w, "Person").c;
    const bot = carrier(w, "Bot", false).c;
    const l = load(w, { bookNow: 2.37 });
    const floor = handBidFloorFd(w, person, l);
    expect(floor).toBeCloseTo(0.5 * 2.37, 12);
    expect(handBidFloorBlock(w, person, l, floor)).toBeNull();
    expect(handBidFloorBlock(w, person, l, floor - 0.001)).not.toBeNull();
    expect(handBidFloorFd(w, bot, l)).toBe(0);
    expect(handBidFloorFd(w, person, load(w, { bookNow: 0 }))).toBe(0);
    const off = world(applyLevers(ON, { "board.handBidFloor": 0 }));
    expect(handBidFloorFd(off, carrier(off, "Person").c, load(off))).toBe(0);
  });
});

describe("the checkpoint", () => {
  it("a world with a loan in default goes through the checkpoint writer and reader and steps on identically", () => {
    const make = () => {
      const { w, c, loan } = borrower(ON);
      check(w, 1);
      check(w, 2);
      return { w, c, loan };
    };
    const a = make();
    const b = make();
    expect(a.loan.status).toBe("defaulted");
    const r = decodeWorld(encodeWorld(a.w), { cfg: a.w.cfg, net: a.w.net, feeds: a.w.feeds }).w;
    const rl = r.purchaseLoans.find((l) => l.id === a.loan.id)!;
    expect([rl.missedOwed, rl.cureByDay, rl.status]).toEqual([b.loan.missedOwed, 20, "defaulted"]);
    expect(encodeWorld(r)).toBe(encodeWorld(b.w));
    const rc = r.companies[a.c.id - 1]!;
    for (const [w, c] of [[r, rc], [b.w, b.c]] as const) {
      w.t = 17 * DAY;
      setCash(w, c, 3_000);
      expect(applyAction(w, c.id, { type: "cure_loan", loanId: a.loan.id })).toEqual({ ok: true });
    }
    expect(rl.principalFd).toBeCloseTo(ORIGINAL - 2_000, 6);
    for (let h = 0; h < 5 * 24; h++) {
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
    const books = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating, c.orders, c.reputation, c.credit]);
    return sha(JSON.stringify({ t: w.t, next: w.nextLoadId, books, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, staff: w.staff, rng: w.rng, loans: w.purchaseLoans, lending: w.purchaseLending, accounts: [...w.ledger.accounts()] }));
  }

  it("a bots-only world on the live levers steps ten days the same with the switch on and off", () => {
    expect(botsWorld(LIVE)).toBe(botsWorld(applyLevers(LIVE, { "equipmentFinance.purchase.cure.enabled": false })));
  }, 300_000);
});

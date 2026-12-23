import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, COMMODITIES, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  activeContracts,
  addTruck,
  allowanceFd,
  allowanceHeldFd,
  applyAction,
  bookLoad,
  bill,
  buyFd,
  cashOutFees,
  cashNowRate,
  checkSolvency,
  companyAccount,
  createWorld,
  dailyAllowance,
  dailyFees,
  decodeWorld,
  encodeWorld,
  feeAuthority,
  feeBridgeHeld as feeBridgeHeldOf,
  feeDueUsd,
  feeCeased,
  feeComebackDay,
  feeComebackUsd,
  feeCredit,
  feeCloseNow,
  feeFdFor,
  feeFileUsd,
  feeFiler,
  feeFree,
  feeNextDue,
  feeOwed,
  feePaidUp,
  feeParked,
  feePrepayRoom,
  feePriceUsd,
  feeRecord,
  FEES_HELD,
  feeMoneyFrom,
  feeState,
  feeTruckLimit,
  feeTruckRefusal,
  feeWeekBill,
  formCompany,
  fuelStationAt,
  generateRoundFreight,
  giveUp,
  HAUL_POT,
  haulPot,
  haulPotDrawn,
  launchToken,
  listTruck,
  lotListings,
  monthlyFactory,
  monthlyFuelTax,
  noteDelivery,
  offerLease,
  payCompany,
  payFuel,
  payPermits,
  PERMANENT_BAR,
  processLiquidations,
  revoke,
  runDays,
  sellFromStock,
  serviceBill,
  shopAt,
  bestSource,
  startLiquidation,
  stepHour,
  tradeInOffer,
  truckCap,
  type Action,
  type Company,
  type Contract,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
} from "@lanes/engine";
import { detachTruck, seatDriver } from "../src/world.js";

/**
 * The fees (token.fees; fees.ts): free to start, the authority fee with interest at the first cash-out, the weekly fee
 * from the first week, unpaid means stop, two bills unpaid in a row liquidate, the forfeit to the haul pot, the comeback,
 * and weeks paid ahead.
 */
const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);
const ON = applyLevers(LIVE, { "token.fees.enabled": true });
const USD = applyLevers(ON, { "token.fees.payIn": "usd" });
const K = ON.token.fees;
const DAY = LIVE.time.gameMinutesPerDay;
const DAL = net.hubs.findIndex((h) => h.id === "DAL");
const lane = net.lanes.find((l) => l.origin === DAL && l.miles > 300 && l.miles < 600)!;
const DRY = COMMODITIES.findIndex((c) => c.equipment === "van" && c.spoilHours === null);

const world = (cfg: EconomyConfig, seed = 7): World => createWorld({ cfg, net, feeds: neutralFeeds, seed });
const cash = (w: World, c: Company) => w.ledger.balance(companyAccount(c.id));
const money = (x: number) => Math.round(x * 100) / 100;

/** A person's carrier at Dallas with one crewed owned van and 400,000 FD (a free-path start with its leased van instead). */
function carrier(w: World, name: string, freePath = false): { c: Company; truck: Truck } {
  const c = formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath, human: true });
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  const truck = freePath ? w.trucksByCompany.get(c.id)![0]! : addTruck(w, c, "owned", "workhorse", "van");
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  return { c, truck };
}
const van = (w: World, c: Company): Truck => addTruck(w, c, "owned", "workhorse", "van");
/** A truck leaves the company's fleet for good. */
function gone(w: World, t: Truck): void {
  detachTruck(w, t);
  t.status = "retired";
}

/** The fees' daily step at the last minute of `day`. */
function endDay(w: World, day: number): void {
  w.t = (day + 1) * DAY - 1;
  dailyFees(w, day);
}
const endDays = (w: World, from: number, to: number) => {
  for (let d = from; d <= to; d++) endDay(w, d);
};
const pay = (w: World, c: Company, extra: Partial<{ file: boolean; prepayWeeks: number }> = {}, inn: "fd" | "usd" = "fd") => applyAction(w, c.id, { type: "pay_fee", in: inn, ...extra });

/** An open van load on the Dallas lane. */
function load(w: World): Load {
  const l: Load = {
    id: w.nextLoadId++, laneId: lane.id, origin: lane.origin, dest: lane.dest, miles: lane.miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 3, spotShipperRate: 3, refRate: 2.5, ceiling: 2.8, bookNow: 2.0,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: DRY, originPlace: PLACE_OF_HUB[lane.origin]!, destPlace: PLACE_OF_HUB[lane.dest]!, appointmentT: 1e12, slotT: 0, routeHours: lane.miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
  };
  w.loads.set(l.id, l);
  return l;
}

/** A person's brokerage formed beside its carrier (both sides linked), with `fd` of its own. */
function brokerage(w: World, c: Company, name: string, fd = 0): Company {
  const b = formCompany(w, { name, role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
  b.partnerId = c.id;
  c.partnerId = b.id;
  if (fd > 0) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(b.id), fd, "test");
  return b;
}

/** A launched world: one funded company of the game's keeps the pool's float, so the launch has something to price. */
function launchedWorld(cfg: EconomyConfig): World {
  const w = world(cfg);
  const seed = formCompany(w, { name: "Seed", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false });
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(seed.id), 200_000, "test");
  seed.milesTotal = 1_000;
  seed.usd.wallet = 1_000;
  expect(applyAction(w, seed.id, { type: "bid_auction", usd: 1_000 })).toEqual({ ok: true }); // the pool opens with dollars
  launchToken(w);
  return w;
}

/** A company two bills behind: liquidated at the end of day 55. */
function liquidated(cfg: EconomyConfig, freePath = true) {
  const w = world(cfg);
  const { c, truck } = carrier(w, "Larch", freePath);
  endDays(w, 0, 55);
  return { w, c, truck };
}

describe("the switch", () => {
  it("is off in the base config and the live levers, with the owner's values under it", () => {
    for (const cfg of [economyConfig, LIVE]) {
      expect(cfg.token.fees).toEqual({
        enabled: false, authorityUsd: 25, interestPctMonth: 5, monthDays: 120, weekUsd: 5, weekDays: 28, includedTrucks: 3, extraTruckUsd: 0.5,
        liquidateAfterWeeks: 2, payIn: "fd", burnShare: 0.5, forfeitBurnShare: 0.5, repostContracts: true,
        prepay: { enabled: true, discountPct: 5, discountFromWeeks: 4, maxWeeks: 12 }, cashOutFeePct: 0, comebackUsd: 0,
      });
    }
  });

  it("off: a populated world's days write nothing for the fees, and no company is limited, stopped or held", () => {
    const w = createWorld({ cfg: LIVE, net, feeds: neutralFeeds, seed: 5 });
    populate(w, { freeOwnerOperators: 20, fleets: 3, brokers: 3 });
    const { c } = carrier(w, "Alder");
    for (let h = 0; h < 30 * 24; h++) stepHour(w, ruleBotHook);
    expect(w.fees).toBeUndefined();
    expect(w.allowance).toBeUndefined();
    expect(w.ledger.balance(FEES_HELD)).toBe(0);
    expect([feeState(w, c), feeRecord(w, c), feeOwed(w, c), feeNextDue(w, c), feeCredit(w, c)]).toEqual(["none", null, null, null, null]);
    expect([feeParked(w, c), feeCeased(w, c), feeTruckLimit(w, c), feePaidUp(w, c)]).toEqual([false, false, Infinity, true]);
    expect(pay(w, c)).toEqual({ ok: false, reason: "there are no fees" });
  });
});

describe("the weekly fee", () => {
  it("falls due at the end of the company's 28th day: $5 for up to three trucks, idle ones included", () => {
    const w = world(ON);
    const { c } = carrier(w, "Birch");
    van(w, c);
    van(w, c); // three trucks, two of them idle all week
    endDays(w, 0, 26);
    expect(feeNextDue(w, c)).toEqual({ day: 28, usd: 5, overdue: false });
    expect(feeState(w, c)).toBe("dueSoon"); // a real day (4 game days) from its bill
    expect(feeDueUsd(w, c)).toBe(0);
    endDay(w, 27);
    expect(feeDueUsd(w, c)).toBe(5);
    expect(feeState(w, c)).toBe("stopped");
    expect(feeOwed(w, c)).toMatchObject({ dueUsd: 5, dueDay: 28, weekUsd: 5, trucksOver: 0, trucksUsd: 0, creditUsedUsd: 0, unpaidInARow: 1 });
    expect(feeNextDue(w, c)).toEqual({ day: 27, usd: 5, overdue: true });
  });

  it("the fourth truck adds $0.50, at the most the company had in service in the week, even if it went before the bill", () => {
    const w = world(ON);
    const { c } = carrier(w, "Cedar");
    expect(pay(w, c, { file: true })).toEqual({ ok: true }); // filed: more than three trucks
    endDays(w, 0, 9);
    const [a, b, d] = [van(w, c), van(w, c), van(w, c)];
    endDays(w, 10, 11); // four trucks at a day's end
    gone(w, a);
    endDays(w, 12, 27);
    expect(feeDueUsd(w, c)).toBe(5.5);
    expect(feeOwed(w, c)).toMatchObject({ dueUsd: 5.5, weekUsd: 5, trucksOver: 1, trucksUsd: 0.5 });
    expect(pay(w, c)).toEqual({ ok: true });
    // The next week starts from the fleet at the bill: three trucks, then five for a day.
    endDays(w, 28, 40);
    van(w, c);
    van(w, c);
    endDay(w, 41);
    gone(w, b);
    gone(w, d);
    endDays(w, 42, 55);
    expect(feeDueUsd(w, c)).toBe(6);
  });

  it("paid on the last minute of the week's last day, the company carries on; unpaid at that day's end, it is liquidated", () => {
    for (const paid of [true, false]) {
      const w = world(ON);
      const { c } = carrier(w, "Dogwood", true);
      endDays(w, 0, 54);
      expect(feeDueUsd(w, c)).toBe(5);
      w.t = 56 * DAY - 1; // the last minute of day 55
      if (paid) expect(pay(w, c)).toEqual({ ok: true });
      dailyFees(w, 55);
      if (paid) {
        expect([c.liquidatingSince, c.authority.status, feeDueUsd(w, c), feeState(w, c)]).toEqual([null, "active", 5, "stopped"]);
        continue;
      }
      expect(c.liquidatingSince).toBe(55);
      expect(c.authority.status).toBe("revoked");
      expect(c.authority.barredUntil).toBe(PERMANENT_BAR);
      expect(feeState(w, c)).toBe("liquidated");
      expect(feeRecord(w, c)!.owed).toEqual([[5, 28], [5, 56]]);
      expect(feeDueUsd(w, c)).toBe(0); // in its liquidation it pays nothing more
    }
  });
});

describe("a stopped company", () => {
  it("may only pay and bring money in; its booked load is delivered and paid, it books and hires nothing new, and its cash-outs wait", () => {
    const w = world(ON);
    const { c, truck } = carrier(w, "Elm");
    endDay(w, 0); // its account opens
    w.t = 27 * DAY + 20 * 60;
    const first = load(w);
    expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: first.id })).toEqual({ ok: true });
    while (w.t < 28 * DAY) stepHour(w); // the day's end: the bill falls due
    expect(feeCeased(w, c)).toBe(true);
    expect(truck.loadId).toBe(first.id);
    const second = load(w);
    expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: second.id })).toEqual({ ok: false, reason: "a fee is due: pay it first" });
    expect(applyAction(w, c.id, { type: "wait" })).toEqual({ ok: true });
    const revenue = c.operating.revenueFd;
    for (let h = 0; h < 96 && w.loads.has(first.id); h++) stepHour(w);
    expect(w.loads.has(first.id)).toBe(false);
    expect(c.operating.revenueFd).toBeGreaterThan(revenue);
    expect(bookLoad(w, c, truck, second, 0, true)).toBe("a fee is due: pay it to book loads again");
    expect(second.status).toBe("open");
    expect(feeBridgeHeldOf(w, c)).toBe(true);
    expect(pay(w, c)).toEqual({ ok: true });
    expect([feeCeased(w, c), feeBridgeHeldOf(w, c)]).toEqual([false, true]); // not filed yet: cash-outs still wait
  });

  it("a person's brokerage goes by its carrier", () => {
    const w = world(ON);
    const { c } = carrier(w, "Fir");
    const b = formCompany(w, { name: "Fir Logistics", role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
    b.partnerId = c.id;
    endDays(w, 0, 27);
    expect([feeCeased(w, b), feeState(w, b)]).toEqual([true, "stopped"]);
    expect(applyAction(w, b.id, { type: "sell_fd", fd: 50 })).toEqual({ ok: false, reason: "its carrier has a fee due" });
    expect(applyAction(w, b.id, { type: "set_vetting", tier: 1 })).toEqual({ ok: true }); // a setting that moves no money
    expect(applyAction(w, b.id, { type: "wait" })).toEqual({ ok: true });
  });

  it("brings money in to pay: the orders that move FD to it pass, the ones that move it out don't", () => {
    const w = world(ON);
    const { c } = carrier(w, "Hazel");
    const b = formCompany(w, { name: "Hazel Freight", role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
    b.partnerId = c.id;
    c.partnerId = b.id;
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(b.id), 1_000, "test");
    endDays(w, 0, 27);
    const stop = { ok: false, reason: "a fee is due: pay it first" };
    expect(feeCeased(w, c)).toBe(true);
    for (const a of [
      { type: "wait" },
      { type: "reserve_withdraw", fd: 10 },
      { type: "cash_invoice", receivableId: 1 },
      { type: "cancel_withdrawal" },
      { type: "buy_fd", usd: 10 },
      { type: "bid_auction", usd: 10 },
      { type: "withdraw_pool", line: "insurance", amountFd: 10 },
      { type: "unstake_fd", fd: 10, instant: false },
      { type: "withdraw_finance", amountFd: 10 },
      { type: "claim_airdrop_now" },
    ] as const) {
      expect(applyAction(w, c.id, a)).not.toEqual(stop);
      expect(applyAction(w, b.id, a)).not.toEqual({ ok: false, reason: "its carrier has a fee due" });
    }
    // From the brokerage into the carrier that owes, not the other way.
    const before = cash(w, c);
    expect(applyAction(w, b.id, { type: "transfer_capital", fd: 100 })).toEqual({ ok: true });
    expect(cash(w, c)).toBeCloseTo(before + 100, 6);
    expect(applyAction(w, c.id, { type: "transfer_capital", fd: 50 })).toEqual(stop);
    expect(applyAction(w, c.id, { type: "sell_fd", fd: 50 })).toEqual(stop);
    // Once the token is live FD is bought on the pool: the auction bid is the fee's to refuse.
    w.token.launchDay = 27;
    expect(applyAction(w, c.id, { type: "bid_auction", usd: 10 })).toEqual(stop);
    expect(applyAction(w, c.id, { type: "buy_fd", usd: 10 })).not.toEqual(stop);
  });

  it("each week that falls due while one is unpaid is added with its own day (liquidateAfterWeeks 3)", () => {
    const w = world(applyLevers(ON, { "token.fees.liquidateAfterWeeks": 3 }));
    const { c } = carrier(w, "Ivy");
    endDays(w, 0, 55);
    expect(c.liquidatingSince).toBe(null);
    expect(feeDueUsd(w, c)).toBe(10);
    expect(feeOwed(w, c)).toMatchObject({ dueUsd: 10, dueDay: 28, dueWeeks: [{ usd: 5, dueDay: 28 }, { usd: 5, dueDay: 56 }], weekUsd: 10, unpaidInARow: 2 });
    endDays(w, 56, 83);
    expect(c.liquidatingSince).toBe(83);
    expect(feeRecord(w, c)!.owed).toEqual([[5, 28], [5, 56], [5, 84]]);
  });

  it("paying what is due pays every week in it", () => {
    const w = world(applyLevers(ON, { "token.fees.liquidateAfterWeeks": 3 }));
    const { c } = carrier(w, "Juniper");
    endDays(w, 0, 55);
    expect(pay(w, c)).toEqual({ ok: true });
    expect(feeRecord(w, c)).toMatchObject({ dueUsd: 0, bills: [], unpaid: 0, weeksPaid: 2 });
    expect(feeCeased(w, c)).toBe(false);
  });
});

describe("a closed company and its brokerage", () => {
  it("take no order but pay_fee from the liquidation until the comeback; a brokerage then trades again", () => {
    const w = world(ON);
    const { c } = carrier(w, "Larch", true);
    const b = brokerage(w, c, "Larch Logistics");
    endDays(w, 0, 55);
    const own = { ok: false, reason: "the company was liquidated for unpaid fees: pay them to come back once its liquidation is over" };
    const its = { ok: false, reason: "its carrier was liquidated for unpaid fees" };
    // In its liquidation: it can't come back yet.
    expect([feeCeased(w, c), feeCeased(w, b), feeRecord(w, c)!.shut]).toEqual([true, true, false]);
    expect(applyAction(w, b.id, { type: "set_vetting", tier: 1 })).toEqual(its);
    expect(applyAction(w, b.id, { type: "wait" })).toEqual(its);
    expect(applyAction(w, b.id, { type: "transfer_capital", fd: 10 })).toEqual(its);
    expect(applyAction(w, c.id, { type: "wait" })).toEqual(own);
    expect(pay(w, c)).toEqual({ ok: false, reason: "the company is being liquidated for unpaid fees: it may come back once that is over" });
    // Shut: the same.
    endDays(w, 56, 56 + w.cfg.insolvency.restartAfterDays);
    expect([feeCeased(w, c), feeCeased(w, b), feeRecord(w, c)!.shut]).toEqual([true, true, true]);
    expect(applyAction(w, b.id, { type: "set_vetting", tier: 1 })).toEqual(its);
    expect(applyAction(w, c.id, { type: "refile_authority" })).toEqual(own);
    // Back, paid from the wallet: both trade again.
    c.usd.wallet = 100;
    expect(pay(w, c)).toEqual({ ok: true });
    expect([feeCeased(w, c), feeCeased(w, b)]).toEqual([false, false]);
    expect([b.authority.status, b.liquidatingSince]).toEqual(["active", null]);
    expect(applyAction(w, b.id, { type: "set_vetting", tier: 1 })).toEqual({ ok: true });
  });

  it("a bar the safety rules set before the liquidation: the comeback ends the closure and the bar runs on to its day", () => {
    for (const back of [90, 130]) {
      const w = world(ON);
      const { c } = carrier(w, "Laurel", true);
      endDays(w, 0, 40);
      c.authority.status = "revoked"; // a bar to day 120 the safety rules set (with no liquidation of its own)
      c.authority.barredUntil = 120;
      endDays(w, 41, 55);
      expect([c.liquidatingSince, c.authority.barredUntil, feeRecord(w, c)!.bar]).toEqual([55, PERMANENT_BAR, 120]);
      endDays(w, 56, back - 1);
      expect(applyAction(w, c.id, { type: "refile_authority" })).not.toEqual({ ok: true }); // the bar can't end while it is closed
      w.t = back * DAY + 60;
      c.usd.wallet = 100;
      expect(pay(w, c)).toEqual({ ok: true });
      expect(feeRecord(w, c)).toMatchObject({ closed: false, shut: false, owed: [], bar: null });
      if (back === 130) {
        expect([c.authority.status, c.liquidatingSince]).toEqual(["active", null]); // its own bar was over: back at once
        continue;
      }
      expect([c.authority.status, c.authority.barredUntil, feeCeased(w, c)]).toEqual(["revoked", 120, false]);
      expect(applyAction(w, c.id, { type: "refile_authority" })).toEqual({ ok: false, reason: "barred until day 120" });
      w.t = 120 * DAY + 60;
      expect(applyAction(w, c.id, { type: "refile_authority" })).toEqual({ ok: true }); // the usual refile restarts it
      endDay(w, 120);
      expect([c.authority.status, c.liquidatingSince, feeRecord(w, c)!.auth, feeRecord(w, c)!.authFrom, feeState(w, c)]).toEqual(["active", null, false, 121, "paidUp"]);
    }
  });

  it("barred for good before the liquidation: no comeback", () => {
    const w = world(ON);
    const { c } = carrier(w, "Linden", true);
    endDays(w, 0, 40);
    c.authority.status = "revoked";
    c.authority.barredUntil = PERMANENT_BAR;
    endDays(w, 41, 56 + w.cfg.insolvency.restartAfterDays);
    expect(feeComebackUsd(w, c)).toBe(null);
    c.usd.wallet = 100;
    expect(pay(w, c)).toEqual({ ok: false, reason: "this account is barred for good" });
    expect(applyAction(w, c.id, { type: "buy_fd", usd: 10 })).toEqual({ ok: false, reason: "the company was liquidated for unpaid fees: pay them to come back once its liquidation is over" });
  });

  it("a safety revocation after the fee liquidation changes nothing: the comeback restarts it", () => {
    const { w, c } = liquidated(ON);
    revoke(w, c, "Unsatisfactory.", 400);
    expect(c.authority.barredUntil).toBe(PERMANENT_BAR);
    endDays(w, 56, 56 + w.cfg.insolvency.restartAfterDays);
    c.usd.wallet = 100;
    expect(pay(w, c)).toEqual({ ok: true });
    expect([c.authority.status, c.liquidatingSince]).toEqual(["active", null]);
  });
});

describe("the next bill and odd settings", () => {
  it("the next bill is read on the most trucks at a day's end this week, or today's if more", () => {
    const w = world(ON);
    const { c } = carrier(w, "Olive");
    expect(pay(w, c, { file: true })).toEqual({ ok: true });
    endDays(w, 0, 2);
    const more = [van(w, c), van(w, c), van(w, c), van(w, c)];
    expect(feeNextDue(w, c)).toEqual({ day: 28, usd: 6, overdue: false }); // five trucks now
    endDay(w, 3);
    for (const t of more.slice(0, 3)) gone(w, t);
    expect(feeNextDue(w, c)).toEqual({ day: 28, usd: 6, overdue: false }); // two left, five at day 3's end
    endDays(w, 4, 27);
    expect(feeDueUsd(w, c)).toBe(6);
  });

  it("a week or an interest month under a day counts as one day", () => {
    const w = world(applyLevers(ON, { "token.fees.weekDays": 0, "token.fees.monthDays": 0, "token.fees.liquidateAfterWeeks": 0 }));
    const { c } = carrier(w, "Nettle");
    endDays(w, 0, 3);
    expect(feeRecord(w, c)!.next).toBe(5);
    expect(feeOwed(w, c)!.dueWeeks.map((x) => x.dueDay)).toEqual([1, 2, 3, 4]);
    expect(feeDueUsd(w, c)).toBe(20);
    expect(feeAuthority(w, c)!.usd).toBeCloseTo(K.authorityUsd * Math.pow(1 + K.interestPctMonth / 100, 3), 1);
  });

  it("a carrier stopped for a fee isn't offered a contract another company left", () => {
    const w = world(applyLevers(ON, { "contracts.direct.enabled": false }));
    const { c } = carrier(w, "Quince", true);
    w.t = 12 * DAY;
    const { c: other } = carrier(w, "Sumac"); // its first bill falls due at day 40
    const k: Contract = { id: 1, carrierId: c.id, origin: lane.origin, dest: lane.dest, laneId: lane.id, equipment: "van", originPlace: PLACE_OF_HUB[lane.origin]!, destPlace: PLACE_OF_HUB[lane.dest]!, ratePerMile: 2, loadsPerWeek: 1, startDay: 0, endDay: 200, offerExpiresDay: 0, tendered: 0, accepted: 0, acceptance: 1, cut: false, status: "active", stakeFd: 0 };
    w.contracts.push(k);
    endDays(w, 0, 55);
    expect([k.status, feeCeased(w, other)]).toEqual(["ended", true]);
    expect(w.contracts.filter((x) => x.carrierId === other.id)).toEqual([]);
  });
});

describe("what the page reads", () => {
  it("the week's bill so far, on the week's peak trucks and on today's, with its parts; a brokerage reads its carrier's", () => {
    const w = world(ON);
    const { c } = carrier(w, "Pawpaw");
    const b = formCompany(w, { name: "Pawpaw Freight", role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
    b.partnerId = c.id;
    expect(pay(w, c, { file: true })).toEqual({ ok: true });
    endDays(w, 0, 2);
    expect(feeWeekBill(w, c)).toEqual({ peak: { usd: 5, baseUsd: 5, trucks: 1, extraTrucks: 0, extraUsd: 0 }, today: { usd: 5, baseUsd: 5, trucks: 1, extraTrucks: 0, extraUsd: 0 } });
    const more = [van(w, c), van(w, c), van(w, c), van(w, c)];
    const five = { usd: 6, baseUsd: 5, trucks: 5, extraTrucks: 2, extraUsd: 1 };
    expect(feeWeekBill(w, c)).toEqual({ peak: five, today: five });
    endDay(w, 3);
    for (const t of more.slice(0, 2)) gone(w, t);
    const three = { usd: 5, baseUsd: 5, trucks: 3, extraTrucks: 0, extraUsd: 0 };
    expect(feeWeekBill(w, c)).toEqual({ peak: five, today: three });
    expect(feeWeekBill(w, b)).toEqual(feeWeekBill(w, c));
    endDays(w, 4, 27);
    expect(feeDueUsd(w, c)).toBe(6);
    expect(feeWeekBill(w, c)).toEqual({ peak: three, today: three }); // the next week starts from the fleet at the bill
  });

  it("the account opens at the join: the first bill's day is fixed from the company's first day", () => {
    const w = world(ON);
    endDays(w, 0, 11);
    w.t = 12 * DAY + 60;
    const { c } = carrier(w, "Persimmon");
    const b = formCompany(w, { name: "Persimmon Freight", role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
    b.partnerId = c.id;
    expect(feeRecord(w, c)).toMatchObject({ next: 12 + K.weekDays, authFrom: 12 });
    expect(feeRecord(w, b)).toBe(null); // the brokerage goes by its carrier's
    expect(feeNextDue(w, c)).toEqual({ day: 12 + K.weekDays, usd: 5, overdue: false });
    expect(feeNextDue(w, b)).toEqual(feeNextDue(w, c));
    expect([feeFiler(w, c), feeFiler(w, b)]).toEqual([c, c]);
    w.t = 15 * DAY + 60; // days later, before any day's end has run: the same day
    expect(feeNextDue(w, c)!.day).toBe(12 + K.weekDays);
    endDay(w, 12);
    expect(feeRecord(w, c)!.next).toBe(12 + K.weekDays);
    endDays(w, 13, 12 + K.weekDays - 1);
    expect(feeOwed(w, c)!.dueDay).toBe(12 + K.weekDays);
  });

  it("a company closed for fees reads what it owes, what coming back costs and from when, while it is being liquidated too", () => {
    const { w, c } = liquidated(ON);
    const earliest = 55 + w.cfg.insolvency.restartAfterDays + 1;
    w.t = 60 * DAY + 60;
    const owed60 = money(money(5 * Math.pow(1.05, (60 - 28) / 120)) + money(5 * Math.pow(1.05, (60 - 56) / 120)));
    expect(feeComebackUsd(w, c)).toBeCloseTo(owed60, 1);
    expect(feeComebackDay(w, c)).toEqual({ day: earliest, now: false });
    expect(feeOwed(w, c)).toMatchObject({ dueUsd: 0, unpaidWeeks: [{ dueDay: 28 }, { dueDay: 56 }], comebackDay: { day: earliest, now: false } });
    expect(feeOwed(w, c)!.comebackUsd).toBeCloseTo(owed60, 1);
    expect(feeFileUsd(w, c)).toBe(0); // pay_fee can't take it yet
    endDays(w, 56, earliest - 1);
    w.t = earliest * DAY + 60;
    expect(feeComebackDay(w, c)).toEqual({ day: earliest, now: true });
    expect(feeFileUsd(w, c)).toBe(feeComebackUsd(w, c));
  });
});

describe("the page's further reads", () => {
  it("a fee in FD always has a price: the pool's, else the last a fee was counted at, else the launch's", () => {
    const w = world(ON);
    const { c } = carrier(w, "Quassia");
    const pool = "co:pool:exchange";
    endDays(w, 0, 27);
    w.token.launchDay = 20;
    w.token.launchPriceUsd = 0.02;
    w.token.poolUsd = 0; // launched, no dollars on the bid side
    expect(feePriceUsd(w)).toBe(0.02);
    const before = cash(w, c);
    expect(pay(w, c)).toEqual({ ok: true });
    expect(before - cash(w, c)).toBeCloseTo(250, 6);
    w.ledger.post(w.t, "faucet:starting_grant", pool, 1_000, "test");
    w.token.poolUsd = 40;
    expect(feePriceUsd(w)).toBeCloseTo(0.04, 9);
    endDays(w, 28, 55);
    expect(pay(w, c)).toEqual({ ok: true });
    w.token.poolUsd = 0;
    expect(feePriceUsd(w)).toBeCloseTo(0.04, 9); // the last price a fee was counted at
    expect(feeFdFor(w, 5)).toBe(125);
    w.fees!.lastPriceUsd = undefined;
    w.token.launchPriceUsd = 0;
    expect(feePriceUsd(w)).toBe(w.cfg.token.catalogue.usdWindow.referencePriceUsd);
  });

  it("who files: a carrier itself, a person's brokerage its carrier; none for the game's companies or with the fees off", () => {
    const w = world(ON);
    const { c } = carrier(w, "Rue");
    const b = formCompany(w, { name: "Rue Freight", role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
    b.partnerId = c.id;
    const bot = formCompany(w, { name: "Saltbush", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: true });
    expect([feeFiler(w, c), feeFiler(w, b), feeFiler(w, bot)]).toEqual([c, c, null]);
    expect(feeFiler(world(LIVE), c)).toBe(null);
  });

  it("the room left to pay ahead: twelve weeks of today's bill less the credit held", () => {
    const w = world(ON);
    const { c } = carrier(w, "Tansy");
    expect(feePrepayRoom(w, c)).toEqual({ usd: 60, weeks: 12 });
    expect(pay(w, c, { prepayWeeks: 5 })).toEqual({ ok: true });
    expect(feePrepayRoom(w, c)).toEqual({ usd: 35, weeks: 7 });
    expect(pay(w, c, { prepayWeeks: 8 })).toEqual({ ok: false, reason: "at most 12 weeks ahead" });
    expect(pay(w, c, { prepayWeeks: 7 })).toEqual({ ok: true });
    expect(feePrepayRoom(w, c)).toEqual({ usd: 0, weeks: 0 });
  });

  it("a lot listing says it comes from a fee closure and carries its starting ask; with the fees off the lot reads nothing", () => {
    const w = world(ON);
    const { c } = carrier(w, "Umbel", true);
    const owned = van(w, c);
    endDays(w, 0, 55);
    processLiquidations(w);
    const [l] = lotListings(w).filter((x) => x.sellerId === c.id);
    expect(l).toMatchObject({ truckId: owned.id, kind: "fireSale", feeClosure: true, startAskFd: l!.askFd });
    w.listings[l!.listingId - 1]!.askFd -= 100; // a week's drop
    expect(lotListings(w)[0]!.startAskFd).toBe(l!.askFd);
    const off = world(LIVE);
    const { c: o } = carrier(off, "Vetch");
    const t = van(off, o);
    expect(typeof listTruck(off, o.id, t, 50_000, 30_000, 1_000)).toBe("object");
    expect(off.listings[0]!.startAskFd).toBe(undefined);
    expect(lotListings(off)).toEqual([]);
  });

  it("before filing the truck limit has its own refusal, and every way to add a truck counts the trucks in service and the tractors on order", () => {
    const w = world(applyLevers(ON, { "freeEntry.leases.enabled": true }));
    const { c } = carrier(w, "Wasabi");
    const limit = { ok: false, reason: "until you file your authority you can run 3 trucks" };
    const order = { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false } as const;
    expect(applyAction(w, c.id, order)).toEqual({ ok: true });
    expect(applyAction(w, c.id, order)).toEqual({ ok: true }); // one in service, two on order
    expect(applyAction(w, c.id, order)).toEqual(limit);
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
    const { c: seller } = carrier(w, "Yarrow");
    expect(pay(w, seller, { file: true })).toEqual({ ok: true });
    const sold = van(w, seller);
    const listing = listTruck(w, seller.id, sold, 30_000, 20_000, 1_000);
    expect(typeof listing).toBe("object");
    expect(applyAction(w, c.id, { type: "buy_listing", listingId: (listing as { id: number }).id })).toEqual(limit);
    expect(applyAction(w, c.id, { type: "lease_truck", trailer: "van" })).toEqual(limit);
    const lent = van(w, seller);
    expect(offerLease(w, seller, lent, w.cfg.assets.playerLeases.weeklyFdRange[0], 1)).toBe(null);
    expect(applyAction(w, c.id, { type: "take_lease", offerId: w.leaseOffers.at(-1)!.id })).toEqual(limit);
    expect(pay(w, c, { file: true })).toEqual({ ok: true });
    expect(feeTruckRefusal(w, c)).toBe(null);
    expect(applyAction(w, c.id, { type: "buy_listing", listingId: (listing as { id: number }).id })).not.toEqual(limit);
    // A trailer on order isn't a truck: two in service and a trailer coming, a third may still come.
    const { c: d } = carrier(w, "Aster");
    van(w, d);
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(d.id), 400_000, "test");
    w.orders.push({ ...w.orders.find((o) => o.companyId === c.id)!, companyId: d.id, kind: "trailer" }); // a trailer alone on order
    expect(feeTruckRefusal(w, d)).toBe(null);
    expect(applyAction(w, d.id, { type: "lease_truck", trailer: "van" })).toEqual({ ok: true });
    expect(applyAction(w, d.id, { type: "lease_truck", trailer: "van" })).toEqual(limit);
  });

  it("a test helper closes a company for unpaid fees through the rule's own path", () => {
    const w = world(ON);
    const { c } = carrier(w, "Zinnia", true);
    endDays(w, 0, 9);
    w.t = 10 * DAY + 60;
    expect(feeCloseNow(w, c)).toBe(null);
    expect([c.liquidatingSince, c.authority.status, feeState(w, c), feeRecord(w, c)!.owed.length]).toEqual([10, "revoked", "liquidated", 2]);
    expect(feeCloseNow(w, c)).toBe("this company pays no fees");
    expect(feeCloseNow(world(LIVE), c)).toBe("there are no fees");
  });
});

describe("a bankruptcy for debts", () => {
  it("sends the company back without authority: the authority fee is owed again at its next cash-out, its interest from that day", () => {
    const w = world(ON);
    const { c } = carrier(w, "Magnolia", true);
    w.t = 5 * DAY + 60;
    expect(pay(w, c, { file: true })).toEqual({ ok: true });
    expect(feeRecord(w, c)!.auth).toBe(true);
    w.t = 10 * DAY + 60;
    startLiquidation(w, c);
    let day = 10;
    for (; c.liquidatingSince !== null && day < 60; day++) {
      w.t = day * DAY + 120;
      processLiquidations(w);
      endDay(w, day);
    }
    expect(c.liquidatingSince).toBe(null);
    expect(feeRecord(w, c)).toMatchObject({ auth: false, authFrom: day, liq: false });
    expect(feeAuthority(w, c)).toMatchObject({ principalUsd: K.authorityUsd, sinceDay: day });
    expect(feeFree(w, c)).toBe(true);
  });
});

describe("the authority fee", () => {
  it("grows 5% a real month from the company's first day, a partial month by its share, and is paid with the week due at the first cash-out", () => {
    const w = world(ON);
    const { c } = carrier(w, "Ginkgo");
    endDays(w, 0, 27);
    expect(pay(w, c)).toEqual({ ok: true }); // the first week, paid without filing
    endDays(w, 28, 59);
    const at = (day: number) => {
      w.t = day * DAY;
      return feeAuthority(w, c);
    };
    expect(at(0)).toEqual({ usd: 25, principalUsd: 25, sinceDay: 0 });
    expect(at(60)!.usd).toBe(money(25 * Math.sqrt(1.05))); // half a month: 25.62
    expect(at(120)!.usd).toBe(26.25);
    expect(at(180)!.usd).toBe(money(25 * 1.05 * Math.sqrt(1.05))); // 26.90
    w.t = 60 * DAY;
    expect(feeDueUsd(w, c)).toBe(5); // the bill of day 56
    expect(feeFileUsd(w, c)).toBe(money(25.62 + 5));
    expect(cashOutFees(w, c)).toEqual({ usd: 30.62, authorityUsd: 25.62, dueUsd: 5, cashOutPct: 0 });
    expect(applyAction(w, c.id, { type: "sell_fd", fd: 100 })).not.toEqual({ ok: true });
    const before = cash(w, c);
    const fd = feeFdFor(w, 30.62);
    expect(pay(w, c, { file: true })).toEqual({ ok: true });
    expect(before - cash(w, c)).toBeCloseTo(fd, 2);
    expect([feeRecord(w, c)!.auth, feeDueUsd(w, c), feeAuthority(w, c), feeFileUsd(w, c)]).toEqual([true, 0, null, 0]);
    expect(pay(w, c, { file: true })).toEqual({ ok: false, reason: "nothing is due" });
  });

  it("until it files the company runs at most three trucks", () => {
    const w = world(ON);
    const { c } = carrier(w, "Hazel");
    endDay(w, 0);
    van(w, c);
    van(w, c);
    expect(truckCap(w, c)).toBe(3);
    expect(() => van(w, c)).toThrow(/at truck cap/);
    expect(pay(w, c, { file: true })).toEqual({ ok: true });
    expect(truckCap(w, c)).toBeGreaterThan(3);
    van(w, c);
  });

  it("with the allowance on, the allowance its loads earn before filing is held and counts from the filing", () => {
    const both = applyLevers(ON, { "token.exchange.allowance.enabled": true, "token.exchange.allowance.rampMiles": 0, "token.exchange.allowance.beforeLaunch": 1 });
    const w = world(both);
    const { c, truck } = carrier(w, "Ivy");
    endDay(w, 0);
    const l = load(w);
    noteDelivery(w, c, truck, l, false);
    expect([allowanceFd(w, c), allowanceHeldFd(w, c)]).toEqual([0, l.miles]);
    expect(pay(w, c, { file: true })).toEqual({ ok: true });
    expect([allowanceFd(w, c), allowanceHeldFd(w, c)]).toEqual([l.miles, 0]);
  });
});

describe("paying", () => {
  it("in FD at the day's price: half burned, half held in the studio's account", () => {
    const w = world(ON);
    const { c } = carrier(w, "Juniper");
    endDays(w, 0, 27);
    const fd = feeFdFor(w, 5);
    const burned = w.ledger.balance("sink:buyback");
    expect(pay(w, c, {}, "usd")).toEqual({ ok: false, reason: "fees are paid in FD" });
    expect(pay(w, c)).toEqual({ ok: true });
    expect(w.ledger.balance("sink:buyback") - burned).toBeCloseTo(money(fd / 2), 2);
    expect(w.ledger.balance(FEES_HELD)).toBeCloseTo(fd - money(fd / 2), 2);
    expect(feeRecord(w, c)).toMatchObject({ paidFd: fd, paidFdUsd: 5, weeksPaid: 1 });
    w.ledger.assertBalanced();
  });

  it("in dollars (payIn usd): half waits to buy FD back, half is the studio's revenue", () => {
    const w = world(USD);
    const { c } = carrier(w, "Kauri");
    c.usd.wallet = 100;
    endDays(w, 0, 27);
    const escrow = w.token.treasury.seedEscrowUsd;
    expect(pay(w, c)).toEqual({ ok: false, reason: "fees are paid in dollars" });
    expect(pay(w, c, {}, "usd")).toEqual({ ok: true });
    expect(c.usd.wallet).toBe(95);
    expect(w.token.treasury.seedEscrowUsd - escrow).toBe(2.5);
    expect(w.fees!.revenueUsd).toBe(2.5);
    c.usd.wallet = 1;
    endDays(w, 28, 55);
    expect(pay(w, c, {}, "usd")).toEqual({ ok: false, reason: "not enough dollars" });
  });

  it("weeks ahead take the discount from discountFromWeeks at once: 4, full price under four; 1, every time", () => {
    const paid = (cfg: EconomyConfig, n: number) => {
      const w = world(cfg);
      const { c } = carrier(w, "Alder");
      endDay(w, 0);
      const before = cash(w, c);
      expect(pay(w, c, { prepayWeeks: n })).toEqual({ ok: true });
      expect(feeCredit(w, c)!.usd).toBe(5 * n); // the credit is at face value either way
      return before - cash(w, c);
    };
    const w = world(ON);
    expect(ON.token.fees.prepay.discountFromWeeks).toBe(4);
    expect(paid(ON, 1)).toBeCloseTo(feeFdFor(w, 5), 6);
    expect(paid(ON, 3)).toBeCloseTo(feeFdFor(w, 15), 6);
    expect(paid(ON, 4)).toBeCloseTo(feeFdFor(w, 19), 6);
    expect(paid(ON, 6)).toBeCloseTo(feeFdFor(w, 28.5), 6);
    const ONE = applyLevers(ON, { "token.fees.prepay.discountFromWeeks": 1 });
    expect(paid(ONE, 1)).toBeCloseTo(feeFdFor(w, 4.75), 6);
    expect(paid(ONE, 3)).toBeCloseTo(feeFdFor(w, 14.25), 6);
  });

  it("weeks ahead: 5% off, held at face value and drawn first, across a fleet that grows; never more than 12 weeks", () => {
    const w = world(ON);
    const { c } = carrier(w, "Larch");
    endDay(w, 0);
    expect(pay(w, c, { file: true })).toEqual({ ok: true }); // filed: more than three trucks
    expect(pay(w, c, { prepayWeeks: 13 })).toEqual({ ok: false, reason: "at most 12 weeks ahead" });
    const before = cash(w, c);
    expect(pay(w, c, { prepayWeeks: 4 })).toEqual({ ok: true });
    expect(before - cash(w, c)).toBeCloseTo(feeFdFor(w, 19), 2);
    expect(feeCredit(w, c)).toEqual({ usd: 20, weeks: 4, runsOutDay: 28 + 4 * 28 });
    expect(feeNextDue(w, c)).toEqual({ day: 28, usd: 0, overdue: false });
    for (let i = 0; i < 4; i++) van(w, c); // five trucks: $6 a week
    expect(feeCredit(w, c)).toEqual({ usd: 20, weeks: 3, runsOutDay: 28 + 3 * 28 });
    endDays(w, 1, 27);
    expect([feeDueUsd(w, c), feeRecord(w, c)!.credit]).toEqual([0, 14]);
    endDays(w, 28, 83);
    expect([feeDueUsd(w, c), feeRecord(w, c)!.credit]).toEqual([0, 2]);
    endDays(w, 84, 111);
    expect([feeDueUsd(w, c), feeRecord(w, c)!.credit]).toEqual([4, 0]);
    expect(feeOwed(w, c)).toMatchObject({ dueUsd: 4, weekUsd: 5, trucksOver: 2, trucksUsd: 1, creditUsedUsd: 2 });
    expect(pay(w, c, { prepayWeeks: 1 })).toEqual({ ok: false, reason: "pay the fee that is due first" });
    expect(feeRecord(w, c)!.weeksPaid).toBe(3);
  });
});

describe("liquidation for fees", () => {
  it("with a loan and a lease: the owned truck is fire-sold on the lot, its loan closes with the sale, the lease goes back at the end, and what is left is forfeited", () => {
    const w = world(ON);
    const { c } = carrier(w, "Maple", true);
    const owned = van(w, c);
    w.purchaseLoans.push({ id: w.purchaseLoans.length + 1, borrowerId: c.id, orderId: 0, truckId: owned.id, originalFd: 10_000, principalFd: 8_000, weeklyRate: 0.004, termWeeks: 52, stakeFd: 0, missed: 0, status: "active" });
    endDays(w, 0, 55);
    expect(c.liquidatingSince).toBe(55);
    processLiquidations(w);
    const lot = lotListings(w).filter((l) => l.sellerId === c.id);
    expect(lot.map((l) => [l.truckId, l.kind])).toEqual([[owned.id, "fireSale"]]);
    expect(lot[0]!.nextAskFd).toBeCloseTo(lot[0]!.askFd - w.listings.find((l) => l.id === lot[0]!.listingId)!.stepFd, 6);
    expect(lot[0]!.nextDropDay).toBe(55); // the weekly step at the end of day 55 ((55 + 1) % 7 === 0)
    // Another company takes it: first taker wins; the loan closes with the sale.
    const { c: buyer } = carrier(w, "Nyssa");
    expect(pay(w, buyer, { file: true })).toEqual({ ok: true });
    expect(applyAction(w, buyer.id, { type: "buy_listing", listingId: lot[0]!.listingId })).toEqual({ ok: true });
    expect(w.purchaseLoans[0]!.status).not.toBe("active");
    // The leased van stays until the fleet is gone and the wait is over, then goes back; the company is shut and forfeits.
    const npc = w.trucksByCompany.get(c.id)!.find((t) => t.lease === "npc")!;
    w.ledger.lock(companyAccount(c.id), 1_000);
    const held = cash(w, c);
    const burned = w.ledger.balance("sink:buyback");
    endDays(w, 56, 56 + w.cfg.insolvency.restartAfterDays);
    expect(npc.status).toBe("retired");
    expect(feeRecord(w, c)!.shut).toBe(true);
    expect(cash(w, c)).toBeCloseTo(held - Math.floor(held * 100) / 100, 2);
    expect(w.ledger.balance("sink:buyback") - burned).toBeCloseTo(money(Math.floor(held * 100) / 100 / 2), 1);
    expect(w.ledger.balance(HAUL_POT)).toBeGreaterThan(held / 2 - 1);
    expect(w.fees!.potLockedFd).toBeCloseTo(500, 0); // the spend-only share of what went to the pot
    // And every day after while it stays closed: what comes in is forfeited too.
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 100, "test");
    endDay(w, 57 + w.cfg.insolvency.restartAfterDays);
    expect(cash(w, c)).toBeLessThan(0.01);
  });

  it("with no paid-up company to share it, the forfeit waits in the pot; a stopped carrier's miles are not paid", () => {
    const { w, c } = liquidated(ON);
    const { c: other, truck } = carrier(w, "Oak");
    endDays(w, 56, 90); // the other carrier's first bill (day 84) goes unpaid
    const pot = w.ledger.balance(HAUL_POT);
    expect(pot).toBeGreaterThan(0);
    expect(feeState(w, c)).toBe("liquidated");
    expect(feeParked(w, other)).toBe(true); // the other carrier never paid either
    for (let d = 0; d < 14; d++) dailyAllowance(w, 100 + d);
    noteDelivery(w, other, truck, load(w), false);
    expect(haulPot(w)).toMatchObject({ fd: pot, ratePerMile: 0 });
    expect(w.ledger.balance(HAUL_POT)).toBe(pot);
  });

  it("the pot pays a paid-up carrier by the loaded mile, the spend-only share locked again", () => {
    const { w } = liquidated(ON);
    const { c: other, truck } = carrier(w, "Pine");
    const day0 = 57;
    endDays(w, 56, 56 + w.cfg.insolvency.restartAfterDays);
    expect(feePaidUp(w, other)).toBe(true);
    const l = load(w);
    for (let d = 0; d < 7; d++) dailyAllowance(w, day0 + d);
    noteDelivery(w, other, truck, l, false); // the period's miles
    for (let d = 7; d < 14; d++) dailyAllowance(w, day0 + d);
    const rate = haulPot(w).ratePerMile;
    expect(rate).toBeCloseTo(w.ledger.balance(HAUL_POT) / l.miles, 9);
    const before = cash(w, other);
    expect(haulPotDrawn(w, other)).toEqual({ totalFd: 0, periodFd: 0, periodStart: haulPot(w).periodStart });
    noteDelivery(w, other, truck, load(w), false);
    const got = cash(w, other) - before;
    expect(got).toBeCloseTo(Math.floor(rate * l.miles * 100) / 100, 1);
    // What it drew: in all and this period; a brokerage reads its carrier's; a new period starts from 0.
    const b = formCompany(w, { name: "Pine Freight", role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
    b.partnerId = other.id;
    expect(haulPotDrawn(w, other)!.totalFd).toBeCloseTo(got, 6);
    expect(haulPotDrawn(w, other)!.periodFd).toBeCloseTo(got, 6);
    expect(haulPotDrawn(w, b)).toEqual(haulPotDrawn(w, other));
    for (let d = 14; d < 21; d++) dailyAllowance(w, day0 + d);
    expect(haulPotDrawn(w, other)!.periodFd).toBe(0);
    expect(haulPotDrawn(w, other)!.totalFd).toBeCloseTo(got, 6);
  });

  it("the comeback: the unpaid weeks with interest; back without authority, its weeks from that day", () => {
    const { w, c } = liquidated(ON);
    endDays(w, 56, 56 + w.cfg.insolvency.restartAfterDays);
    expect(feeRecord(w, c)!.shut).toBe(true);
    const day = 120;
    w.t = day * DAY + 60;
    const owed = money(5 * Math.pow(1.05, (day - 28) / 120)) + money(5 * Math.pow(1.05, (day - 56) / 120));
    expect(feeComebackUsd(w, c)).toBeCloseTo(owed, 1);
    expect(feeOwed(w, c)!.unpaidWeeks.map((x) => x.dueDay)).toEqual([28, 56]);
    expect(applyAction(w, c.id, { type: "refile_authority" })).not.toEqual({ ok: true });
    c.usd.wallet = 100; // before the launch: the wallet pays what its FD doesn't
    expect(pay(w, c)).toEqual({ ok: true });
    expect([c.authority.status, c.liquidatingSince, feeState(w, c)]).toEqual(["active", null, "paidUp"]);
    expect(feeRecord(w, c)).toMatchObject({ auth: false, closed: false, shut: false, owed: [], authFrom: day, next: day + 1 + K.weekDays, dueUsd: 0 });
    expect(feeAuthority(w, c)!.sinceDay).toBe(day);
  });
});

describe("contracts at a liquidation for fees", () => {
  it("each active contract ends and is offered to another local carrier on the same lane and volume", () => {
    const w = world(applyLevers(ON, { "contracts.direct.enabled": false }));
    const { c } = carrier(w, "Quince", true);
    const { c: other } = carrier(w, "Rowan");
    expect(pay(w, other, { prepayWeeks: 3 })).toEqual({ ok: true });
    const k: Contract = { id: 1, carrierId: c.id, origin: lane.origin, dest: lane.dest, laneId: lane.id, equipment: "van", originPlace: PLACE_OF_HUB[lane.origin]!, destPlace: PLACE_OF_HUB[lane.dest]!, ratePerMile: 2, loadsPerWeek: 1, startDay: 0, endDay: 200, offerExpiresDay: 0, tendered: 0, accepted: 0, acceptance: 1, cut: false, status: "active", stakeFd: 0 };
    w.contracts.push(k);
    endDays(w, 0, 55);
    expect(k.status).toBe("ended");
    expect(activeContracts(w, c.id)).toEqual([]);
    const offered = w.contracts.filter((x) => x.carrierId === other.id);
    expect(offered.map((x) => [x.status, x.origin, x.dest, x.equipment, x.loadsPerWeek])).toEqual([["offered", lane.origin, lane.dest, "van", 1]]);
  });
});

describe("the fees switched on over a world that has run", () => {
  it("an existing company's weeks and its authority fee's interest start that day; nothing is billed for the past", () => {
    const w = world(LIVE);
    const { c } = carrier(w, "Sumac");
    w.t = 40 * DAY;
    const on = decodeWorld(encodeWorld(w), { cfg: ON, net: w.net, feeds: w.feeds }).w;
    const c2 = on.companies.find((x) => x.id === c.id)!;
    endDay(on, 40);
    expect([feeDueUsd(on, c2), c2.liquidatingSince, feeState(on, c2)]).toEqual([0, null, "paidUp"]);
    expect(feeNextDue(on, c2)).toEqual({ day: 68, usd: 5, overdue: false });
    expect(feeAuthority(on, c2)).toEqual({ usd: 25, principalUsd: 25, sinceDay: 40 });
  });

  it("the state travels in the world's checkpoint", () => {
    const w = world(ON);
    const { c } = carrier(w, "Tupelo");
    endDays(w, 0, 27);
    expect(pay(w, c, { prepayWeeks: 1 })).toEqual({ ok: false, reason: "pay the fee that is due first" });
    const back = decodeWorld(encodeWorld(w), { cfg: ON, net: w.net, feeds: w.feeds }).w;
    expect(back.fees).toEqual(w.fees);
  });
});

describe("the closure waits for everything the company owns", () => {
  it("a tractor out on lease and a trailer on the lot at the lapse: it is shut only once both are gone, and their sales are forfeited", () => {
    const w = world(ON);
    const { c } = carrier(w, "Acacia", true);
    const rig = van(w, c);
    expect(offerLease(w, c, rig, w.cfg.assets.playerLeases.weeklyFdRange[0], 1)).toBe(null);
    const { c: lessee } = carrier(w, "Baobab", true);
    expect(pay(w, lessee, { prepayWeeks: 12 })).toEqual({ ok: true });
    expect(applyAction(w, lessee.id, { type: "take_lease", offerId: w.leaseOffers.at(-1)!.id })).toEqual({ ok: true });
    seatDriver(w, w.staffByCompany.get(lessee.id)!.find((s) => s.owner)!, rig);
    const days = (from: number, to: number) => {
      for (let d = from; d <= to; d++) {
        w.t = d * DAY + 120;
        processLiquidations(w);
        endDay(w, d);
      }
    };
    days(0, 49);
    w.t = 50 * DAY + 60;
    const trip = load(w);
    expect(applyAction(w, lessee.id, { type: "book_load", truckId: rig.id, loadId: trip.id })).toEqual({ ok: true });
    days(50, 80);
    expect(c.liquidatingSince).toBe(55);
    const lot = w.listings.find((l) => l.status === "open" && l.sellerId === c.id && l.trailerId)!;
    expect(lot).toBeDefined();
    expect([rig.companyId, feeRecord(w, c)!.shut]).toEqual([lessee.id, false]);
    // Another company takes the trailer at its ask: the tractor is still out, so the company is not shut.
    const { c: buyer } = carrier(w, "Cassia");
    expect(pay(w, buyer, { prepayWeeks: 12 })).toEqual({ ok: true });
    w.t = 81 * DAY + 60;
    expect(applyAction(w, buyer.id, { type: "buy_listing", listingId: lot.id })).toEqual({ ok: true });
    days(81, 85);
    expect(feeRecord(w, c)!.shut).toBe(false);
    // The trip ends; the tractor comes back at a day's end and goes on the lot; once it is sold the company is shut.
    w.t = 86 * DAY;
    let sold = false;
    for (let h = 0; h < 8 * 24 && !feeRecord(w, c)!.shut; h++) {
      const l = w.listings.find((x) => x.status === "open" && x.sellerId === c.id && x.truckId === rig.id);
      if (l && !sold) {
        expect(applyAction(w, buyer.id, { type: "buy_listing", listingId: l.id })).toEqual({ ok: true });
        sold = true;
      }
      stepHour(w);
    }
    expect([sold, feeRecord(w, c)!.shut, rig.companyId]).toEqual([true, true, buyer.id]);
    expect(cash(w, c)).toBeLessThan(0.01);
    expect(c.usd.wallet).toBe(0);
    expect(pay(w, c)).toEqual({ ok: false, reason: "not enough FD or dollars" });
  });

  it("is not shut before insolvency.restartAfterDays have passed since its liquidation began, and is shut at that day's end", () => {
    const { w, c } = liquidated(ON);
    const last = 55 + w.cfg.insolvency.restartAfterDays;
    endDays(w, 56, last - 1);
    expect(feeRecord(w, c)!.shut).toBe(false);
    expect(w.trucksByCompany.get(c.id)!.some((t) => t.lease === "npc" && t.status !== "retired")).toBe(true);
    endDay(w, last);
    expect(feeRecord(w, c)!.shut).toBe(true);
  });
});

describe("paying the comeback", () => {
  it("after the launch: once shut it may buy FD to pay with, and what the day's comeback doesn't spend is forfeited at the day's end", () => {
    const w = launchedWorld(ON);
    const { c } = carrier(w, "Elder", true);
    const own = { ok: false, reason: "the company was liquidated for unpaid fees: pay them to come back once its liquidation is over" };
    endDays(w, 0, 68);
    c.usd.wallet = 1_000;
    expect(applyAction(w, c.id, { type: "buy_fd", usd: 10 })).toEqual(own); // not shut yet
    endDay(w, 69);
    expect(feeRecord(w, c)!.shut).toBe(true);
    w.t = 70 * DAY + 60;
    expect(pay(w, c)).toEqual({ ok: false, reason: "not enough FD" });
    expect(applyAction(w, c.id, { type: "buy_fd", usd: 10 })).toEqual({ ok: true });
    expect(cash(w, c)).toBeGreaterThan(0);
    expect(applyAction(w, c.id, { type: "sell_fd", fd: 10 })).toEqual(own);
    endDay(w, 70);
    expect(cash(w, c)).toBeLessThan(0.01); // not spent on the comeback that day: forfeited
    w.t = 71 * DAY + 60;
    const usd = Math.ceil(feeComebackUsd(w, c)! * 1.2) + 1;
    expect(applyAction(w, c.id, { type: "buy_fd", usd })).toEqual({ ok: true });
    expect(pay(w, c)).toEqual({ ok: true });
    expect([c.authority.status, c.liquidatingSince, feeState(w, c)]).toEqual(["active", null, "paidUp"]);
  });

  it("before the launch: the comeback's order pays in dollars, at the day's price, what its FD doesn't cover, as a fee in dollars", () => {
    const { w, c } = liquidated(ON);
    endDays(w, 56, 69);
    expect(feeRecord(w, c)!.shut).toBe(true);
    w.t = 70 * DAY + 60;
    expect(applyAction(w, c.id, { type: "buy_fd", usd: 10 })).toEqual({ ok: false, reason: "FD isn't on the market yet" });
    const due = feeComebackUsd(w, c)!;
    const fd = feeFdFor(w, due);
    c.usd.wallet = 1;
    expect(pay(w, c)).toEqual({ ok: false, reason: "not enough FD or dollars" });
    // Some FD landed today (its paper, say): it pays that much, and the wallet the rest.
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 100, "test");
    c.usd.wallet = 100;
    const [escrow, revenue, burned, held] = [w.token.treasury.seedEscrowUsd, w.fees!.revenueUsd, w.ledger.balance("sink:buyback"), w.ledger.balance(FEES_HELD)];
    expect(pay(w, c)).toEqual({ ok: true });
    const usd = 100 - c.usd.wallet;
    expect(cash(w, c)).toBeCloseTo(0, 6);
    expect(usd).toBeCloseTo((fd - 100) * feePriceUsd(w), 1);
    expect(w.ledger.balance("sink:buyback") - burned + w.ledger.balance(FEES_HELD) - held).toBeCloseTo(100, 6);
    expect(w.token.treasury.seedEscrowUsd - escrow).toBeCloseTo(usd * K.burnShare, 6);
    expect(w.fees!.revenueUsd - revenue).toBeCloseTo(usd * (1 - K.burnShare), 6);
    expect(feeRecord(w, c)).toMatchObject({ closed: false, paidUsd: usd, paidFd: 100 });
  });
});

describe("the owner's brokerage at a closure for fees", () => {
  it("is wound up with its carrier, what was moved to it before the lapse is forfeited once both are shut, and the comeback brings both back", () => {
    const w = world(ON);
    const { c } = carrier(w, "Ginkgo", true);
    const b = brokerage(w, c, "Ginkgo Freight");
    const start = cash(w, b);
    expect(applyAction(w, c.id, { type: "transfer_capital", fd: 100_000 })).toEqual({ ok: true });
    expect(cash(w, b) - start).toBeCloseTo(100_000, 6);
    const moved = cash(w, b);
    endDays(w, 0, 55);
    expect([c.liquidatingSince, b.liquidatingSince, b.authority.status, b.authority.barredUntil]).toEqual([55, 55, "revoked", PERMANENT_BAR]);
    endDays(w, 56, 68);
    expect(cash(w, b)).toBeCloseTo(moved, 6); // held through the liquidation
    const [burned, pot] = [w.ledger.balance("sink:buyback"), w.ledger.balance(HAUL_POT)];
    const carried = cash(w, c);
    endDay(w, 69);
    expect(feeRecord(w, c)!.shut).toBe(true);
    expect([cash(w, c), cash(w, b)].every((x) => x < 0.01)).toBe(true);
    expect(w.ledger.balance("sink:buyback") - burned + w.ledger.balance(HAUL_POT) - pot).toBeCloseTo(Math.floor(moved * 100) / 100 + Math.floor(carried * 100) / 100, 1);
    expect(applyAction(w, b.id, { type: "transfer_capital", fd: 1 })).toEqual({ ok: false, reason: "its carrier was liquidated for unpaid fees" });
    w.t = 70 * DAY + 60;
    c.usd.wallet = 100;
    expect(pay(w, c)).toEqual({ ok: true });
    expect([b.authority.status, b.liquidatingSince, feeCeased(w, b)]).toEqual(["active", null, false]);
    expect(applyAction(w, b.id, { type: "set_vetting", tier: 1 })).toEqual({ ok: true });
  });

  it("its open loads end as a liquidation ends them, and its carrier is shut once none is open", () => {
    const w = world(ON);
    const { c } = carrier(w, "Hawthorn", true);
    const b = brokerage(w, c, "Hawthorn Freight", 50_000);
    endDays(w, 0, 50);
    const posted = load(w); // set-up: the brokerage's load on the board
    posted.brokerId = b.id;
    b.openBrokerLoads++;
    endDays(w, 51, 75);
    expect([b.liquidatingSince, feeRecord(w, c)!.shut]).toEqual([55, false]);
    expect(cash(w, b)).toBeGreaterThan(50_000); // held while its load is open
    giveUp(w, posted); // nobody hauled it before the shipper gave up: the brokerage pays the fall-off
    expect(b.openBrokerLoads).toBe(0);
    endDay(w, 76);
    expect(feeRecord(w, c)!.shut).toBe(true);
    expect(cash(w, b)).toBeLessThan(0.01);
  });

  it("a brokerage whose carrier is barred for good stays closed, and what it holds is forfeited", () => {
    const w = world(ON);
    const { c } = carrier(w, "Ironwood", true);
    const b = brokerage(w, c, "Ironwood Freight", 20_000);
    endDays(w, 0, 40);
    c.authority.status = "revoked"; // barred for good by the safety rules (with no liquidation of its own)
    c.authority.barredUntil = PERMANENT_BAR;
    endDays(w, 41, 100);
    expect(feeRecord(w, c)!.shut).toBe(true);
    c.usd.wallet = 100;
    expect(pay(w, c)).toEqual({ ok: false, reason: "this account is barred for good" });
    w.t = 101 * DAY + 60;
    processLiquidations(w);
    expect([b.authority.status, b.authority.barredUntil, b.liquidatingSince, feeCeased(w, b)]).toEqual(["revoked", PERMANENT_BAR, 55, true]);
    expect(applyAction(w, b.id, { type: "set_vetting", tier: 1 })).toEqual({ ok: false, reason: "its carrier was liquidated for unpaid fees" });
    expect(cash(w, b)).toBeLessThan(0.01);
  });
});

describe("a comeback keeps the company's debts", () => {
  it("its balance and what it holds back for its creditors stay, nothing is written off, and the insolvency rules then read them as for any company", () => {
    const w = world(ON);
    const { c } = carrier(w, "Juniper", true);
    const { c: creditor } = carrier(w, "Kapok");
    const acct = companyAccount(c.id);
    w.ledger.post(w.t, acct, "sink:fuel", cash(w, c), "test"); // set-up: it spent what it had
    expect(payCompany(w, c, creditor.id, 6_000, "test")).toBe(0); // held back for its creditor
    expect(cash(w, c)).toBeCloseTo(-6_000, 6);
    const writtenOff = w.ledger.totals.get("faucet:bankruptcy_writeoff") ?? 0;
    endDays(w, 0, 69);
    expect(feeRecord(w, c)!.shut).toBe(true);
    w.t = 70 * DAY + 60;
    c.usd.wallet = 100;
    expect(pay(w, c)).toEqual({ ok: true });
    expect([c.authority.status, c.liquidatingSince]).toEqual(["active", null]);
    expect(cash(w, c)).toBeCloseTo(-6_000, 6);
    expect(c.owedTo).toEqual([expect.objectContaining({ to: creditor.id, fd: 6_000 })]);
    expect(w.ledger.balance(`co:owed:${c.id}`)).toBeCloseTo(6_000, 6);
    expect(w.ledger.totals.get("faucet:bankruptcy_writeoff") ?? 0).toBe(writtenOff);
    // In debt past the limit at weeksInDebt weekly checks in a row: liquidated as any company is.
    for (let k = 1; k < w.cfg.insolvency.weeksInDebt; k++) checkSolvency(w);
    expect(c.liquidatingSince).toBe(null);
    checkSolvency(w);
    expect(c.liquidatingSince).toBe(70);
    expect(feeRecord(w, c)!.closed).toBe(false);
  });
});

describe("the stop and what earns", () => {
  it("a stopped lessor's open lease offers are withdrawn at the stop, and no offer of its is taken while it is stopped", () => {
    const w = world(ON);
    const { c } = carrier(w, "Laurel");
    const spare = van(w, c);
    const rent = w.cfg.assets.playerLeases.weeklyFdRange[0];
    expect(applyAction(w, c.id, { type: "offer_lease", truckId: spare.id, weeklyFd: rent, minWeeks: 1 })).toEqual({ ok: true });
    const offer = w.leaseOffers.at(-1)!;
    endDays(w, 0, 27);
    expect([feeCeased(w, c), offer.status]).toEqual([true, "withdrawn"]);
    const { c: lessee } = carrier(w, "Mallow");
    expect(applyAction(w, lessee.id, { type: "take_lease", offerId: offer.id })).toEqual({ ok: false, reason: "that offer is gone" });
    expect(applyAction(w, c.id, { type: "offer_lease", truckId: spare.id, weeklyFd: rent, minWeeks: 1 })).toEqual({ ok: false, reason: "a fee is due: pay it first" });
    // An offer standing while it is stopped (set up through the engine's own helper) isn't taken either.
    expect(offerLease(w, c, spare, rent, 1)).toBe(null);
    const again = w.leaseOffers.at(-1)!;
    expect(applyAction(w, lessee.id, { type: "take_lease", offerId: again.id })).toEqual({ ok: false, reason: "the lessor isn't leasing now" });
    expect(pay(w, c)).toEqual({ ok: true });
    expect(applyAction(w, lessee.id, { type: "take_lease", offerId: again.id })).toEqual({ ok: true });
  });

  it("a stopped owner's shop, fuel station, dealership and facility serve only its own trucks, while their upkeep runs on", () => {
    const OPEN = applyLevers(ON, { "unlockLadder.enabled": false, "unlockLadder.beta.enabled": false });
    const w = world(OPEN);
    const { c: owner } = carrier(w, "Nutmeg");
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(owner.id), 2_000_000, "test");
    for (const kind of ["shop", "fuelStation", "dealership"] as const) expect(applyAction(w, owner.id, { type: "buy_business", kind, hubId: "DAL" })).toEqual({ ok: true });
    expect(applyAction(w, owner.id, { type: "buy_facility", facility: "warehouse", hubId: "DAL" })).toEqual({ ok: true });
    monthlyFactory(w); // the dealership takes its stock
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(owner.id), 1_000_000, "test"); // cash for trade-ins
    const { c: other, truck } = carrier(w, "Oakum");
    expect(pay(w, other, { prepayWeeks: 12 })).toEqual({ ok: true });
    const [shop, station, dealer] = w.businesses;
    const facilityLoads = () => {
      let n = 0;
      for (let r = 0; r < 20; r++) n += generateRoundFreight(w).facilityLoads;
      return n;
    };
    const open = () => ({
      shop: shopAt(w, DAL, other.id)?.id ?? 0,
      station: fuelStationAt(w, DAL, other.id)?.id ?? 0,
      dealer: bestSource(w, other.id, "rig", "workhorse", "van").dealershipId,
      tradeIn: tradeInOffer(w, dealer!, truck) > 0,
    });
    expect(open()).toEqual({ shop: shop!.id, station: station!.id, dealer: dealer!.id, tradeIn: true });
    expect(facilityLoads()).toBeGreaterThan(0);
    endDays(w, 0, 27);
    expect(feeCeased(w, owner)).toBe(true);
    expect(open()).toEqual({ shop: 0, station: 0, dealer: 0, tradeIn: false });
    const before = cash(w, owner);
    payFuel(w, other, DAL, 1_000, "test");
    serviceBill(w, other, DAL, 1_000, "repairs", "test");
    expect(cash(w, owner)).toBe(before);
    expect(sellFromStock(w, other, dealer!, "rig", "workhorse", "van")).toBe("that dealership isn't selling now");
    expect(facilityLoads()).toBe(0);
    expect([shopAt(w, DAL, owner.id)?.id, fuelStationAt(w, DAL, owner.id)?.id]).toEqual([shop!.id, station!.id]); // its own trucks
    expect(pay(w, owner)).toEqual({ ok: true });
    expect(open()).toEqual({ shop: shop!.id, station: station!.id, dealer: dealer!.id, tradeIn: true });
  });

  it("a stopped company may change the settings that move no money; closed for fees, it may not", () => {
    const w = world(ON);
    const { c } = carrier(w, "Pecan", true);
    const settings: Action[] = [
      { type: "set_compliance", policy: { hos: "legal", speed: "legal", maintenance: "full" } },
      { type: "set_standing_orders", orders: [] },
      { type: "set_auto_staff", on: false },
      { type: "set_vetting", tier: 1 },
      { type: "set_night_stop", choice: "town" },
      { type: "standing_seen", tier: 1 },
    ];
    endDays(w, 0, 27);
    expect(feeCeased(w, c)).toBe(true);
    for (const a of settings) expect(applyAction(w, c.id, a)).not.toEqual({ ok: false, reason: "a fee is due: pay it first" });
    expect(applyAction(w, c.id, { type: "set_auto_staff", on: false })).toEqual({ ok: true });
    endDays(w, 28, 55);
    for (const a of settings) expect(applyAction(w, c.id, a)).toEqual({ ok: false, reason: "the company was liquidated for unpaid fees: pay them to come back once its liquidation is over" });
  });

  it("a stopped company's standing bids sit out the board's rounds; paid up, the same orders bid", () => {
    const BIDS = applyLevers(ON, { "freeEntry.firstBidByHand": false });
    const orders: StandingOrder[] = [
      { kind: "bid", maxDeadheadMi: 150, price: { mode: "breakEvenPlus", pct: 0.25 } },
      { kind: "floor", breakEvenPlusPct: 0.05 },
    ];
    const rounds = (paid: boolean): number => {
      const w = world(BIDS);
      const { c } = carrier(w, "Quince");
      expect(applyAction(w, c.id, { type: "set_standing_orders", orders })).toEqual({ ok: true });
      endDays(w, 0, 27);
      if (paid) expect(pay(w, c)).toEqual({ ok: true });
      expect(feeCeased(w, c)).toBe(!paid);
      w.t = 28 * DAY;
      const l = load(w); // set-up: a load that pays well at its hub
      l.shipperRate = l.spotShipperRate = l.refRate = l.ceiling = l.bookNow = 10;
      runDays(w, 12 / 24);
      return c.bidStats.truckRounds;
    };
    expect(rounds(true)).toBeGreaterThan(0);
    expect(rounds(false)).toBe(0);
  });

  it("the pot pays nothing for a stopped carrier's delivery, and pays a paid-up one's at the period's rate", () => {
    const { w } = liquidated(ON);
    const { c: paid, truck: t1 } = carrier(w, "Rowan");
    const { c: stopped, truck: t2 } = carrier(w, "Sorrel");
    endDays(w, 56, 83);
    expect(pay(w, paid)).toEqual({ ok: true });
    expect([feePaidUp(w, paid), feeCeased(w, stopped)]).toEqual([true, true]);
    for (let d = 0; d < 7; d++) dailyAllowance(w, 84 + d);
    noteDelivery(w, paid, t1, load(w), false); // the period's miles
    for (let d = 7; d < 14; d++) dailyAllowance(w, 84 + d);
    expect(haulPot(w).ratePerMile).toBeGreaterThan(0);
    const [pot, before] = [w.ledger.balance(HAUL_POT), cash(w, stopped)];
    noteDelivery(w, stopped, t2, load(w), false);
    expect([w.ledger.balance(HAUL_POT), cash(w, stopped)]).toEqual([pot, before]);
    const had = cash(w, paid);
    noteDelivery(w, paid, t1, load(w), false);
    expect(cash(w, paid)).toBeGreaterThan(had);
    expect(w.ledger.balance(HAUL_POT)).toBeLessThan(pot);
  });

  it("a cash-out waiting on the bridge at the shut comes back to the account first and is forfeited with the rest", () => {
    const w = launchedWorld(ON);
    const { c } = carrier(w, "Tamarack", true);
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 5_000_000, "test"); // at the launch's price the authority fee is a million FD
    expect(pay(w, c, { file: true })).toEqual({ ok: true });
    const requested = w.token.bridge.requestedFd;
    expect(applyAction(w, c.id, { type: "sell_fd", fd: 1_000 })).toEqual({ ok: true });
    const queue = `co:bridge:${c.id}`;
    expect([w.ledger.balance(queue), c.withdrawals.length]).toEqual([1_000, 1]);
    endDays(w, 0, 68);
    expect(w.ledger.balance(queue)).toBe(1_000); // a stopped company's request waits
    const [burned, held] = [w.ledger.balance("sink:buyback"), cash(w, c)];
    endDay(w, 69);
    expect(feeRecord(w, c)!.shut).toBe(true);
    expect([w.ledger.balance(queue), c.withdrawals, w.token.bridge.requestedFd]).toEqual([0, [], requested]);
    expect(cash(w, c)).toBeLessThan(0.01);
    expect(w.ledger.balance("sink:buyback") - burned).toBeCloseTo(money(Math.floor((held + 1_000) * 100) / 100 / 2), 1);
  });

  it("after the shut nothing is charged: the month's fuel tax so far is charged at the shut, and no season's permit is renewed", () => {
    const w = world(ON);
    const { c, truck } = carrier(w, "Ulmus", true);
    endDays(w, 0, 19);
    w.t = 20 * DAY + 60;
    const trip = load(w);
    expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: trip.id })).toEqual({ ok: true });
    for (let h = 0; h < 96 && w.loads.has(trip.id); h++) stepHour(w);
    expect(w.loads.has(trip.id)).toBe(false);
    const gal = c.fuelGalMonth;
    expect(gal).toBeGreaterThan(0);
    endDays(w, Math.floor(w.t / DAY), 68);
    const taxed = w.ledger.totals.get("sink:fuel_tax") ?? 0;
    endDay(w, 69);
    expect(feeRecord(w, c)!.shut).toBe(true);
    expect(((w.ledger.totals.get("sink:fuel_tax") ?? 0) - taxed) / 100).toBeCloseTo(gal * w.cfg.costs.fuelTax.perGal, 2);
    expect(c.fuelGalMonth).toBe(0);
    const left = cash(w, c);
    monthlyFuelTax(w);
    payPermits(w, c);
    expect(cash(w, c)).toBe(left);
  });

  it("the pot's spend-only share to a payee in the red is owed, and locked from the next free FD it receives", () => {
    const { w, c } = liquidated(ON);
    w.ledger.lock(companyAccount(c.id), 100_000); // set-up: part of what it forfeits is spend-only
    const { c: other, truck } = carrier(w, "Vervain");
    endDays(w, 56, 69);
    const lockedPot = w.fees!.potLockedFd;
    expect(lockedPot).toBeGreaterThan(0);
    const acct = companyAccount(other.id);
    w.ledger.post(w.t, acct, "sink:fuel", 900_000, "test"); // set-up: deep in the red
    for (let d = 0; d < 7; d++) dailyAllowance(w, 70 + d);
    noteDelivery(w, other, truck, load(w), false);
    for (let d = 7; d < 14; d++) dailyAllowance(w, 70 + d);
    const spendOnly = () => w.fees!.potLockedFd + w.ledger.locked(acct) + w.ledger.lockDebt(acct);
    const before = spendOnly();
    noteDelivery(w, other, truck, load(w), false);
    expect(cash(w, other)).toBeLessThan(0);
    expect(w.fees!.potLockedFd).toBeLessThan(lockedPot);
    expect(w.ledger.lockDebt(acct)).toBeGreaterThan(0);
    expect(spendOnly()).toBeCloseTo(before, 2);
    const owed = w.ledger.lockDebt(acct);
    w.ledger.post(w.t, "faucet:starting_grant", acct, 1_000_000, "test");
    expect(w.ledger.lockDebt(acct)).toBe(0);
    expect(w.ledger.locked(acct)).toBeCloseTo(owed, 6);
  });
});

describe("a closure's trucks in a world run hour by hour", () => {
  for (const assets of [true, false]) {
    it(`assets ${assets ? "on" : "off"}: its owned tractor${assets ? " and its trailer" : ""} go on the lot as a fee closure at the fire sale's falling price, and another company takes them`, () => {
      const cfg = applyLevers(ON, { "assets.enabled": assets });
      const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 5 });
      populate(w, { freeOwnerOperators: 20, fleets: 3, brokers: 3 });
      const { c, truck } = carrier(w, "Wisteria");
      const trailerId = truck.trailerId;
      expect(trailerId !== 0).toBe(assets);
      const { c: buyer } = carrier(w, "Yarrow");
      w.ledger.post(w.t, "faucet:starting_grant", companyAccount(buyer.id), 400_000, "test");
      expect(pay(w, buyer, { prepayWeeks: 12 })).toEqual({ ok: true });
      let seen: ReturnType<typeof lotListings>[number] | undefined;
      for (let h = 0; h < 60 * 24 && !seen; h++) {
        stepHour(w, ruleBotHook);
        seen = lotListings(w).find((l) => l.truckId === truck.id);
      }
      expect([c.liquidatingSince !== null, feeRecord(w, c)!.closed]).toEqual([true, true]);
      expect(seen).toMatchObject({ sellerId: c.id, kind: "fireSale", feeClosure: true, trailerId: 0 });
      const value = seen!.startAskFd! / w.cfg.insolvency.fireSaleStartPctOfValue;
      expect(seen!.askFd).toBeCloseTo(seen!.startAskFd!, 6);
      expect(seen!.floorFd).toBeCloseTo(value * w.cfg.insolvency.fireSaleFloorPctOfValue, 4);
      expect(seen!.nextAskFd).toBeCloseTo(seen!.askFd - value * w.cfg.insolvency.fireSaleStepPctOfValue, 4);
      expect(applyAction(w, buyer.id, { type: "buy_listing", listingId: seen!.listingId })).toEqual({ ok: true });
      expect(truck.companyId).toBe(buyer.id);
      if (assets) expect(w.trailers[trailerId - 1]!.companyId).toBe(buyer.id); // a rig sells with its own trailer
      expect(lotListings(w).some((l) => l.truckId === truck.id)).toBe(false);
    });
  }
});

describe("where the money can come from", () => {
  it("reads, per source a stop leaves open, what each order would bring into the company's cash now; closed for fees, nothing", () => {
    const w = launchedWorld(ON);
    const { c } = carrier(w, "Zelkova");
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 5_000_000, "test"); // at the launch's price the authority fee is a million FD
    expect(pay(w, c, { file: true })).toEqual({ ok: true });
    expect(feeMoneyFrom(w, c)).toMatchObject({ reserve: { fd: 0 }, reserveComing: null, invoices: { fd: 0, count: 0 }, cashOutsFd: 0, brokerageFd: 0 });
    const b = brokerage(w, c, "Zelkova Freight", 10_300);
    expect(applyAction(w, c.id, { type: "reserve_deposit", fd: 1_000 })).toEqual({ ok: true });
    bill(w, { payer: 0, faucet: "faucet:npc_shipper", payee: c, amountFd: 2_000, ref: "test" }); // an NPC shipper's invoice, held
    const invoice = w.receivables.find((r) => r.holder === c.id)!;
    expect(applyAction(w, c.id, { type: "sell_fd", fd: 1_000 })).toEqual({ ok: true });
    endDays(w, 0, 27);
    expect(feeCeased(w, c)).toBe(true);
    const today = Math.floor(w.t / DAY);
    w.t = (today + 1) * DAY + 60;
    const rate = cashNowRate(w, c, invoice) as number;
    const from = feeMoneyFrom(w, c)!;
    expect(from).toEqual({
      reserve: { fd: 1_000, day: today + 1 + w.cfg.cashReserve.settleDays },
      reserveComing: null,
      invoices: { fd: money(2_000 * (1 - rate)), count: 1 },
      cashOutsFd: 1_000 - 1_000 * w.cfg.token.bridge.cancelBurn,
      brokerageFd: Math.floor((cash(w, b) / (1 + w.cfg.brokerage.transferFeePct)) * 100) / 100,
    });
    const gain = (a: Parameters<typeof applyAction>[2], by = c) => {
      const before = cash(w, c);
      expect(applyAction(w, by.id, a)).toEqual({ ok: true });
      return money(cash(w, c) - before);
    };
    expect(gain({ type: "cash_invoice", receivableId: invoice.id })).toBe(from.invoices.fd);
    expect(gain({ type: "cancel_withdrawal" })).toBe(from.cashOutsFd);
    expect(gain({ type: "transfer_capital", fd: from.brokerageFd }, b)).toBe(from.brokerageFd);
    expect(cash(w, b)).toBeLessThan(0.05); // what rounding to the cent leaves
    expect(applyAction(w, c.id, { type: "reserve_withdraw", fd: from.reserve.fd })).toEqual({ ok: true });
    expect(feeMoneyFrom(w, c)).toEqual({ reserve: { fd: 0, day: from.reserve.day }, reserveComing: from.reserve, invoices: { fd: 0, count: 0 }, cashOutsFd: 0, brokerageFd: 0 });
    // Closed for fees: no source is open.
    const { c: d } = carrier(w, "Alder Two");
    expect(applyAction(w, d.id, { type: "reserve_deposit", fd: 1_000 })).toEqual({ ok: true });
    endDays(w, today + 1, today + 60);
    expect(feeRecord(w, d)!.closed).toBe(true);
    expect(feeMoneyFrom(w, d)).toMatchObject({ reserve: { fd: 0 }, invoices: { fd: 0, count: 0 }, cashOutsFd: 0, brokerageFd: 0 });
  });

  it("is null with the fees off", () => {
    const w = world(LIVE);
    const { c } = carrier(w, "Alder Three");
    expect(feeMoneyFrom(w, c)).toBe(null);
  });
});

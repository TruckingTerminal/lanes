import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, gameRunConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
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
  capitalHeld,
  cashOutFees,
  cashNowRate,
  checkSolvency,
  companyAccount,
  createWorld,
  dailyAllowance,
  dailyFees,
  dailyPools,
  dailyReserve,
  dailySafety,
  dailyStaking,
  decodeWorld,
  deliverOrders,
  encodeWorld,
  feeAuthority,
  feeBillPay,
  feeBridgeHeld as feeBridgeHeldOf,
  feeDueUsd,
  feeCeased,
  feeClosureForfeit,
  feeComebackDay,
  feeComebackPay,
  feeComebackUsd,
  feeCredit,
  feeCreditCover,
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
  feeNextDraw,
  feeState,
  feeTruckLimit,
  feeTruckRefusal,
  feeWeekBill,
  feeWindUpFunds,
  formCompany,
  fuelStationAt,
  generateRoundFreight,
  giveUp,
  HAUL_POT,
  haulPot,
  haulPotDrawn,
  launchToken,
  listTruck,
  loanStakeAccount,
  lotListings,
  monthlyFactory,
  monthlyFuelTax,
  noteDelivery,
  offerLease,
  payCompany,
  payFuel,
  payPermits,
  PERMANENT_BAR,
  proStatus,
  reserveHeldFd,
  processLiquidations,
  revoke,
  runDays,
  sellFromStock,
  serviceBill,
  settlementShare,
  shopAt,
  bestSource,
  startLiquidation,
  stepHour,
  stepListings,
  tradeInOffer,
  truckCap,
  truckValue,
  weeklyContracts,
  type Action,
  type Company,
  type Contract,
  type GameEvent,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
} from "@lanes/engine";
import { detachTruck, seatDriver } from "../src/world.js";
import { liveBefore20261226 } from "./live-before-2026-12-26.js";

/**
 * The fees (token.fees; fees.ts): free to start, the authority fee with interest at the first cash-out, the weekly fee
 * from the first week, unpaid means stop, two bills unpaid in a row liquidate, the forfeit to the haul pot, the comeback,
 * and weeks paid ahead.
 */
const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);
/** The fees switched off, and the allowance with them, everything else live. */
const OFF = applyLevers(LIVE, { "token.fees.enabled": false, "token.exchange.allowance.enabled": false });
/** As shipped, the fees on: a bill falling due is taken from the cash (dueFromCash). */
const CASH = applyLevers(LIVE, { "token.fees.enabled": true });
/** Bills paid by the order only (dueFromCash off): the stop as the tests below reach it, with cash in hand. */
const ON = applyLevers(CASH, { "token.fees.dueFromCash": false });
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
  it("is off in the base config and on in the live levers, off under the levers before 2026-12-26 and in a game-run world, with the owner's values under it", () => {
    for (const [cfg, enabled] of [[economyConfig, false], [LIVE, true], [liveBefore20261226(), false], [gameRunConfig(), false]] as const) {
      expect(cfg.token.fees).toEqual({
        enabled, authorityUsd: 25, interestPctMonth: 5, monthDays: 120, weekUsd: 5, weekDays: 28, includedTrucks: 3, extraTruckUsd: 0.5,
        liquidateAfterWeeks: 2, payIn: "fd", burnShare: 0.5, forfeitBurnShare: 0.5, repostContracts: true,
        prepay: { enabled: true, discountPct: 5, discountFromWeeks: 4, maxWeeks: 12 }, cashOutFeePct: 0, comebackUsd: 0,
        dueFromCash: true, shutAuctionGraceDays: 28, launchEndsBetaPaid: true, betaPriceUsd: 0, floorPriceUsd: 0,
      });
    }
  });

  it("off: a populated world's days write nothing for the fees, and no company is limited, stopped or held", () => {
    const w = createWorld({ cfg: OFF, net, feeds: neutralFeeds, seed: 5 });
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
      expect(applyAction(w, c.id, { type: "refile_authority" })).toEqual({ ok: false, reason: "you can't file again before day 120" });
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
    // What pay_fee would answer, before the shut and after it.
    for (const day of [60, 70]) {
      const { w: x, c: d } = liquidated(ON);
      endDays(x, 56, day - 1);
      x.t = day * DAY + 60;
      d.usd.wallet = 100;
      const p = feeComebackPay(x, d)!;
      expect(p.now).toBe(day === 70);
      expect(pay(x, d)).toEqual(p.now ? { ok: true } : { ok: false, reason: p.refusal });
    }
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
    expect(feeFiler(world(OFF), c)).toBe(null);
  });

  it("the room left to pay ahead: twelve weeks of today's bill less the credit held", () => {
    const w = world(ON);
    const { c } = carrier(w, "Tansy");
    expect(feePrepayRoom(w, c)).toEqual({ usd: 60, weeks: 12 });
    expect(pay(w, c, { prepayWeeks: 5 })).toEqual({ ok: true });
    expect(feePrepayRoom(w, c)).toEqual({ usd: 35, weeks: 7 });
    expect(pay(w, c, { prepayWeeks: 8 })).toEqual({ ok: false, reason: "pay at most 12 weeks ahead" });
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
    const off = world(OFF);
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
    expect(feeCloseNow(world(OFF), c)).toBe("there are no fees");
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

  it("a sale waits for the filing and pays nothing toward it: refused before, with the words that say so, and taken whole after", () => {
    const w = launchedWorld(applyLevers(ON, { "token.bridge.enabled": true }));
    const { c } = carrier(w, "Hawthorn");
    const b = brokerage(w, c, "Hawthorn Logistics", 10_000);
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), feeFdFor(w, feeFileUsd(w, c)), "test");
    const [had, hers] = [cash(w, c), cash(w, b)];
    for (const x of [c, b]) {
      expect(applyAction(w, x.id, { type: "sell_fd", fd: 100 })).toEqual({ ok: false, reason: "file your authority first: FD can be sold only once it's filed" });
      expect(x.withdrawals).toEqual([]);
    }
    expect([cash(w, c), cash(w, b), feeFree(w, c)]).toEqual([had, hers, true]);
    // The filing's own order pays the authority fee; the sales after it leave whole, with nothing more taken for it.
    const fee = feeFdFor(w, feeFileUsd(w, c));
    expect(pay(w, c, { file: true })).toEqual({ ok: true });
    expect(had - cash(w, c)).toBeCloseTo(fee, 2);
    for (const x of [c, b]) {
      const before = cash(w, x);
      expect(applyAction(w, x.id, { type: "sell_fd", fd: 100 })).toEqual({ ok: true });
      expect(before - cash(w, x)).toBeCloseTo(100, 2);
      expect(x.withdrawals.map((r) => r.fd)).toEqual([100]);
    }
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
    expect(pay(w, c, { prepayWeeks: 13 })).toEqual({ ok: false, reason: "pay at most 12 weeks ahead" });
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
    expect(pay(w, c, { prepayWeeks: 1 })).toEqual({ ok: false, reason: "pay what's due before you pay ahead" });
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

describe("the capped supply with the fees", () => {
  /** The parts of the cap (ledger.ts minted), in cents. */
  const parts = (w: World) => Math.round((w.ledger.supply() + w.ledger.reserve() + w.ledger.allocated() + w.ledger.burned() + w.ledger.held()) * 100);
  const cap = (w: World) => Math.round(w.ledger.minted() * 100);

  it("a fee paid in FD and a forfeit to the haul pot: supply, reserve, allocations, burned and held add up to the cap, to the cent", () => {
    const w = world(ON);
    const { c } = carrier(w, "Larch", true);
    const { c: payer } = carrier(w, "Maple");
    expect(cap(w)).toBeGreaterThan(0);
    expect([w.ledger.held(), parts(w)]).toEqual([0, cap(w)]);
    endDays(w, 0, 27);
    expect(pay(w, payer)).toEqual({ ok: true });
    expect(w.ledger.held()).toBe(w.ledger.balance(FEES_HELD));
    expect(w.ledger.held()).toBeCloseTo(feeFdFor(w, 5) / 2, 2);
    expect(parts(w)).toBe(cap(w));
    // The other carrier never pays: closed at day 55, its FD goes half to the burn and half to the pot at the shut.
    endDays(w, 28, 55);
    expect(pay(w, payer)).toEqual({ ok: true });
    endDays(w, 56, 56 + w.cfg.insolvency.restartAfterDays);
    expect(feeRecord(w, c)!.shut).toBe(true);
    expect(w.ledger.balance(HAUL_POT)).toBeGreaterThan(100_000);
    expect(w.ledger.held()).toBeCloseTo(w.ledger.balance(FEES_HELD) + w.ledger.balance(HAUL_POT), 6);
    expect(parts(w)).toBe(cap(w));
    w.ledger.assertBalanced();
  });

  it("with the fees off nothing is held, and the other four add up to the cap", () => {
    const w = world(OFF);
    carrier(w, "Nyssa", true);
    for (let h = 0; h < 30 * 24; h++) stepHour(w, ruleBotHook);
    expect(w.ledger.held()).toBe(0);
    expect(parts(w)).toBe(cap(w));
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
    const w = world(liveBefore20261226());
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
    expect(pay(w, c, { prepayWeeks: 1 })).toEqual({ ok: false, reason: "pay what's due before you pay ahead" });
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
  it("after the launch: shut, it buys no FD; the comeback takes the FD it holds and the rest from the wallet's dollars at the day's price, their burn share to the buyback queue", () => {
    const w = launchedWorld(ON);
    const { c } = carrier(w, "Elder", true);
    const own = { ok: false, reason: "the company was liquidated for unpaid fees: pay them to come back once its liquidation is over" };
    endDays(w, 0, 68);
    c.usd.wallet = 1_000;
    expect(applyAction(w, c.id, { type: "buy_fd", usd: 10 })).toEqual(own); // not shut yet
    endDay(w, 69);
    expect(feeRecord(w, c)!.shut).toBe(true);
    w.t = 70 * DAY + 60;
    expect(applyAction(w, c.id, { type: "buy_fd", usd: 10 })).toEqual(own); // shut: none either
    expect(applyAction(w, c.id, { type: "sell_fd", fd: 10 })).toEqual(own);
    c.usd.wallet = 0;
    expect(feeComebackPay(w, c)).toMatchObject({ fromFd: 0, now: false, refusal: "not enough FD or dollars" });
    expect(pay(w, c)).toEqual({ ok: false, reason: "not enough FD or dollars" });
    // FD landed today (its paper, say): it pays with that, and the wallet the rest.
    const half = Math.floor(feeFdFor(w, feeComebackUsd(w, c)!) / 2);
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), half, "test");
    c.usd.wallet = 1_000;
    const p = feeComebackPay(w, c)!;
    expect(p).toMatchObject({ usd: feeComebackUsd(w, c), fromFd: half, now: true, refusal: null });
    expect(Math.abs(p.fromWalletUsd - (p.usd - half * feePriceUsd(w)))).toBeLessThan(0.01 + 1e-9);
    const [queue, revenue, escrow, burned, held] = [w.token.treasury.buybackQueueUsd, w.fees!.revenueUsd, w.token.treasury.seedEscrowUsd, w.ledger.balance("sink:buyback"), w.ledger.balance(FEES_HELD)];
    expect(pay(w, c)).toEqual({ ok: true });
    expect(1_000 - c.usd.wallet).toBeCloseTo(p.fromWalletUsd, 9);
    expect(cash(w, c)).toBeCloseTo(0, 6);
    expect(w.ledger.balance("sink:buyback") - burned + w.ledger.balance(FEES_HELD) - held).toBeCloseTo(half, 6);
    expect(w.token.treasury.buybackQueueUsd - queue).toBeCloseTo(p.fromWalletUsd * K.burnShare, 6);
    expect(w.fees!.revenueUsd - revenue).toBeCloseTo(p.fromWalletUsd * (1 - K.burnShare), 6);
    expect(w.token.treasury.seedEscrowUsd).toBe(escrow);
    expect([c.authority.status, c.liquidatingSince, feeState(w, c)]).toEqual(["active", null, "paidUp"]);
  });

  it("a debt it keeps rides along: with its cash below 0 the wallet pays the whole price, before the launch and after it, and the debt stays", () => {
    for (const launched of [false, true]) {
      const w = launched ? launchedWorld(ON) : world(ON);
      const { c } = carrier(w, "Hackberry", true);
      endDays(w, 0, 69);
      expect(feeRecord(w, c)!.shut).toBe(true);
      w.t = 70 * DAY + 60;
      w.ledger.post(w.t, companyAccount(c.id), "sink:test", 500 + cash(w, c), "test"); // 500 FD below 0
      c.usd.wallet = 1_000;
      const p = feeComebackPay(w, c)!;
      expect(p).toMatchObject({ usd: feeComebackUsd(w, c), fromFd: 0, fromWalletUsd: feeComebackUsd(w, c), now: true });
      expect(pay(w, c)).toEqual({ ok: true });
      expect(1_000 - c.usd.wallet).toBeCloseTo(p.usd, 9);
      expect(cash(w, c)).toBeCloseTo(-500, 6);
      expect(feeState(w, c)).toBe("paidUp");
    }
  });

  it("before the launch: the comeback's order pays in dollars, at the day's price, what its FD doesn't cover, as a fee in dollars", () => {
    const { w, c } = liquidated(ON);
    endDays(w, 56, 69);
    expect(feeRecord(w, c)!.shut).toBe(true);
    w.t = 70 * DAY + 60;
    expect(applyAction(w, c.id, { type: "buy_fd", usd: 10 })).toEqual({ ok: false, reason: "the company was liquidated for unpaid fees: pay them to come back once its liquidation is over" });
    const due = feeComebackUsd(w, c)!;
    const fd = feeFdFor(w, due);
    c.usd.wallet = 1;
    expect(pay(w, c)).toEqual({ ok: false, reason: "not enough FD or dollars" });
    // Some FD landed today (its paper, say): it pays that much, and the wallet the rest.
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 100, "test");
    c.usd.wallet = 100;
    const [escrow, revenue, burned, held] = [w.token.treasury.seedEscrowUsd, w.fees!.revenueUsd, w.ledger.balance("sink:buyback"), w.ledger.balance(FEES_HELD)];
    const p = feeComebackPay(w, c)!;
    expect(p).toMatchObject({ usd: due, fromFd: 100, now: true });
    expect(pay(w, c)).toEqual({ ok: true });
    const usd = 100 - c.usd.wallet;
    expect(usd).toBeCloseTo(p.fromWalletUsd, 9);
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
    expect(applyAction(w, lessee.id, { type: "take_lease", offerId: again.id })).toEqual({ ok: false, reason: "the owner isn't leasing it out now" });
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
    expect(from).toMatchObject({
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
    expect(feeMoneyFrom(w, c)).toMatchObject({ reserve: { fd: 0, day: from.reserve.day }, reserveComing: from.reserve, invoices: { fd: 0, count: 0 }, cashOutsFd: 0, brokerageFd: 0 });
    // Closed for fees: no source is open.
    const { c: d } = carrier(w, "Alder Two");
    expect(applyAction(w, d.id, { type: "reserve_deposit", fd: 1_000 })).toEqual({ ok: true });
    endDays(w, today + 1, today + 60);
    expect(feeRecord(w, d)!.closed).toBe(true);
    expect(feeMoneyFrom(w, d)).toMatchObject({ reserve: { fd: 0 }, invoices: { fd: 0, count: 0 }, cashOutsFd: 0, brokerageFd: 0 });
  });

  it("is null with the fees off", () => {
    const w = world(OFF);
    const { c } = carrier(w, "Alder Three");
    expect(feeMoneyFrom(w, c)).toBe(null);
  });
});

describe("a bill taken from the cash (dueFromCash)", () => {
  it("at its day the credit pays first and the cash the rest, in FD at the day's price split as any fee; the feed is told", () => {
    const w = world(CASH);
    const { c } = carrier(w, "Acacia");
    const seen: GameEvent[] = [];
    w.listener = (e) => void (e.kind === "feePaidFromCash" && seen.push(e));
    expect(pay(w, c, { prepayWeeks: 1 })).toEqual({ ok: true }); // $5 of credit
    expect(pay(w, c, { file: true })).toEqual({ ok: true });
    for (let i = 0; i < 3; i++) van(w, c); // four trucks: the week's bill is $5.50
    endDays(w, 0, 26);
    expect(feeNextDraw(w, c)).toEqual({ day: 28, usd: 5.5, fromCreditUsd: 5, fromCashUsd: 0.5, fromCashFd: 50, lacksFd: 0, covered: true, on: true, tonight: null });
    const [before, burned, held] = [cash(w, c), w.ledger.balance("sink:buyback"), w.ledger.balance(FEES_HELD)];
    endDay(w, 27);
    expect(before - cash(w, c)).toBeCloseTo(50, 6);
    expect(w.ledger.balance("sink:buyback") - burned).toBeCloseTo(25, 6);
    expect(w.ledger.balance(FEES_HELD) - held).toBeCloseTo(25, 6);
    expect(feeRecord(w, c)).toMatchObject({ dueUsd: 0, credit: 0, bills: [], unpaid: 0, weeksPaid: 1 });
    expect([feeState(w, c), feeCeased(w, c)]).toEqual(["paidUp", false]);
    expect(seen).toEqual([{ kind: "feePaidFromCash", companyId: c.id, dueDay: 28, weeks: 1, usd: 0.5, creditUsd: 5, fd: 50, priceUsd: 0.01 }]);
    // The next week no credit is left: the whole bill from the cash.
    endDays(w, 28, 54);
    expect(feeNextDraw(w, c)).toEqual({ day: 56, usd: 5.5, fromCreditUsd: 0, fromCashUsd: 5.5, fromCashFd: 550, lacksFd: 0, covered: true, on: true, tonight: null });
    endDay(w, 55);
    expect(seen[1]).toEqual({ kind: "feePaidFromCash", companyId: c.id, dueDay: 56, weeks: 1, usd: 5.5, creditUsd: 0, fd: 550, priceUsd: 0.01 });
    expect(feeRecord(w, c)!.weeksPaid).toBe(2);
  });

  /** A company whose cash is `held` FD, $1,000 in its wallet, on the day `day` starts, and the draws the feed is told of. */
  function short(cfg: EconomyConfig, held: number, day = 0) {
    const w = world(cfg);
    const { c } = carrier(w, "Baobab");
    w.t = day * DAY;
    w.ledger.post(w.t, companyAccount(c.id), "sink:test", cash(w, c) - held, "test");
    c.usd.wallet = 1_000;
    const seen: GameEvent[] = [];
    w.listener = (e) => void (e.kind === "feePaidFromCash" && seen.push(e));
    return { w, c, seen, give: (fd: number) => w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), fd, "test") };
  }
  const drawn = (c: Company, dueDay: number, weeks = 1) => ({ kind: "feePaidFromCash", companyId: c.id, dueDay, weeks, usd: 5 * weeks, creditUsd: 0, fd: 500 * weeks, priceUsd: 0.01 });

  it("with too little cash for all that is due nothing is taken from it and the company stops; on the first night the cash covers it all it is taken, and the company runs again", () => {
    const { w, c, seen, give } = short(CASH, 499); // a cent's worth short of the $5 bill
    endDays(w, 0, 26);
    expect(feeNextDraw(w, c)).toEqual({ day: 28, usd: 5, fromCreditUsd: 0, fromCashUsd: 5, fromCashFd: 500, lacksFd: 1, covered: false, on: true, tonight: null });
    endDay(w, 27);
    expect(cash(w, c)).toBeCloseTo(499, 6);
    expect([feeDueUsd(w, c), feeCeased(w, c)]).toEqual([5, true]);
    expect(feeNextDraw(w, c)).toEqual({ day: 56, usd: 10, fromCreditUsd: 0, fromCashUsd: 10, fromCashFd: 1_000, lacksFd: 501, covered: false, on: true, tonight: { usd: 5, fd: 500, covered: false, lacksFd: 1 } });
    // The first night it is short still; by the second the cash has come in.
    endDay(w, 28);
    expect([cash(w, c), feeDueUsd(w, c), feeCeased(w, c), seen.length]).toEqual([499, 5, true, 0]);
    give(1);
    expect(feeNextDraw(w, c)!.tonight).toEqual({ usd: 5, fd: 500, covered: true, lacksFd: 0 });
    expect([cash(w, c), feeCeased(w, c)]).toEqual([500, true]); // nothing before the day's end
    const [burned, held] = [w.ledger.balance("sink:buyback"), w.ledger.balance(FEES_HELD)];
    endDay(w, 29);
    expect(seen).toEqual([drawn(c, 28)]);
    expect([cash(w, c), w.ledger.balance("sink:buyback") - burned, w.ledger.balance(FEES_HELD) - held]).toEqual([0, 250, 250]);
    expect(feeRecord(w, c)).toMatchObject({ dueUsd: 0, bills: [], unpaid: 0, weeksPaid: 1, closed: false, next: 56 });
    expect([feeState(w, c), feeCeased(w, c), feeNextDraw(w, c)!.tonight]).toEqual(["paidUp", false, null]);
    // Paid once: the next draw is the next bill's.
    give(5_000);
    endDays(w, 30, 54);
    expect(seen.length).toBe(1);
    endDay(w, 55);
    expect(seen[1]).toEqual(drawn(c, 56));
    expect([c.usd.wallet, c.usd.in]).toEqual([1_000, 0]); // no dollar of the wallet's in any of it
  });

  it("names the FD the cash lacks for the next bill's draw and for tonight's, 0 when it covers it, a cash below 0 added; covered is true exactly when a draw lacks nothing", () => {
    // An odd price: $5 and $10.50 are 681.20 and 1,430.52 FD, each to the cent rounded up.
    const odd = applyLevers(CASH, { "token.launch.auction.reservePriceUsd": 0.00734 });
    const at = (w: World, c: Company, fd: number) => {
      w.ledger.post(w.t, companyAccount(c.id), "sink:test", cash(w, c) + 100_000, "test");
      w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 100_000 + fd, "test");
      expect(cash(w, c)).toBe(fd);
      return feeNextDraw(w, c)!;
    };
    const { w, c } = short(odd, 10_000);
    const b = brokerage(w, c, "Baobab Freight");
    expect(pay(w, c, { file: true })).toEqual({ ok: true }); // more than three trucks, below
    endDays(w, 0, 20);
    const next = at(w, c, 0).fromCashFd;
    expect([next, at(w, c, 0).tonight]).toEqual([681.2, null]);
    for (const [held, lacks] of [[5_000, 0], [next, 0], [money(next - 0.01), 0.01], [0, next], [-1_234.56, money(next + 1_234.56)]] as const) {
      expect([held, at(w, c, held)]).toEqual([held, expect.objectContaining({ fromCashFd: next, lacksFd: lacks, covered: lacks === 0, tonight: null })]);
      expect(feeNextDraw(w, b)).toEqual(feeNextDraw(w, c)); // a brokerage: its carrier's
    }
    // Stopped: tonight's draw is the bill unpaid, the next bill's that and the week's; a fourth truck adds $0.50.
    endDays(w, 21, 27);
    c.usd.wallet = 0;
    expect(feeCeased(w, c)).toBe(true);
    for (let i = 0; i < 3; i++) van(w, c);
    endDays(w, 28, 29);
    const both = at(w, c, 0).fromCashFd;
    expect(both).toBe(money(681.2 + 749.32));
    for (const [held, one, all] of [[5_000, 0, 0], [both, 0, 0], [money(both - 0.01), 0, 0.01], [next, 0, 749.32], [money(next - 0.01), 0.01, 749.33], [-0.5, 681.7, money(both + 0.5)], [-1_234.56, money(next + 1_234.56), money(both + 1_234.56)]] as const) {
      expect([held, at(w, c, held)]).toEqual([held, expect.objectContaining({ fromCashFd: both, lacksFd: all, covered: all === 0, tonight: { usd: 5, fd: next, covered: one === 0, lacksFd: one } })]);
      // What it says of tonight is what tonight does.
      const x = decodeWorld(encodeWorld(w), { cfg: odd, net: w.net, feeds: w.feeds }).w;
      endDay(x, 30);
      expect([held, feeDueUsd(x, x.companies[c.id - 1]!), money(held - cash(x, x.companies[c.id - 1]!))]).toEqual([held, one === 0 ? 0 : 5, one === 0 ? next : 0]);
    }
    // Nothing drawn from the cash: its owner's switch off, or the credit paying all of it. Then it lacks nothing.
    expect(applyAction(w, c.id, { type: "set_fee_from_cash", on: false })).toEqual({ ok: true });
    expect(at(w, c, -300)).toMatchObject({ fromCashFd: 0, lacksFd: 0, covered: false, on: false, tonight: null });
    const paid = short(CASH, 10_000);
    expect(pay(paid.w, paid.c, { prepayWeeks: 1 })).toEqual({ ok: true });
    expect(at(paid.w, paid.c, -300)).toMatchObject({ fromCreditUsd: 5, fromCashFd: 0, lacksFd: 0, covered: true, on: true, tonight: null });
  });

  it("on a bill's own midnight the bill unpaid is taken first, then the new one: one the cash doesn't cover is the first unpaid week, not the second", () => {
    for (const [give, draws] of [[1_200, 2], [700, 1]] as const) {
      const t = short(CASH, 100);
      endDays(t.w, 0, 54);
      expect(feeRecord(t.w, t.c)!.bills).toEqual([[5, 28]]);
      t.give(give - 100);
      expect(feeNextDraw(t.w, t.c)).toMatchObject({ day: 56, fromCashFd: 1_000, covered: draws === 2, tonight: { usd: 5, fd: 500, covered: true } });
      endDay(t.w, 55);
      expect(t.seen).toEqual([drawn(t.c, 28), drawn(t.c, 56)].slice(0, draws));
      expect(cash(t.w, t.c)).toBe(give - 500 * draws);
      expect(feeRecord(t.w, t.c)).toMatchObject(draws === 2 ? { dueUsd: 0, bills: [], unpaid: 0, weeksPaid: 2 } : { dueUsd: 5, bills: [[5, 56]], unpaid: 1, weeksPaid: 1 });
      expect([t.c.liquidatingSince, feeRecord(t.w, t.c)!.closed, feeCeased(t.w, t.c)]).toEqual([null, false, draws === 1]);
      if (draws === 2) continue;
      // Left there, the bill of day 56 is the first of the two that close it.
      endDays(t.w, 56, 82);
      expect(feeRecord(t.w, t.c)!.closed).toBe(false);
      endDay(t.w, 83);
      expect(feeRecord(t.w, t.c)).toMatchObject({ closed: true, owed: [[5, 56], [5, 84]] });
    }
  });

  it("cash that stays short is never drawn, nor the wallet's dollars: the company stays stopped and is closed on the day of its second bill", () => {
    const { w, c, seen } = short(CASH, 499);
    for (let day = 0; day <= 54; day++) {
      endDay(w, day);
      expect([cash(w, c), c.usd.wallet, c.usd.in, feeCeased(w, c), feeRecord(w, c)!.closed]).toEqual([499, 1_000, 0, day >= 27, false]);
    }
    endDay(w, 55);
    expect([feeRecord(w, c)!.closed, c.liquidatingSince, feeRecord(w, c)!.owed]).toEqual([true, 55, [[5, 28], [5, 56]]]);
    expect([seen, c.usd.wallet, c.usd.in]).toEqual([[], 1_000, 0]);
  });

  it("with its owner's switch off, or dueFromCash off, no night takes a bill unpaid, whatever the cash", () => {
    for (const cfg of [CASH, ON]) {
      const { w, c, seen } = short(cfg, 100_000);
      if (cfg === CASH) expect(applyAction(w, c.id, { type: "set_fee_from_cash", on: false })).toEqual({ ok: true });
      endDays(w, 0, 27);
      expect(feeNextDraw(w, c)).toEqual(cfg === CASH ? { day: 56, usd: 10, fromCreditUsd: 0, fromCashUsd: 0, fromCashFd: 0, lacksFd: 0, covered: false, on: false, tonight: null } : null);
      endDays(w, 28, 54);
      expect([cash(w, c), feeDueUsd(w, c), feeCeased(w, c)]).toEqual([100_000, 5, true]);
      endDay(w, 55);
      expect([feeRecord(w, c)!.closed, c.liquidatingSince, seen]).toEqual([true, 55, []]);
    }
  });

  it("all that is due or nothing: with two bills unpaid (liquidateAfterWeeks 3) the cash pays none until it covers both", () => {
    const { w, c, seen, give } = short(applyLevers(CASH, { "token.fees.liquidateAfterWeeks": 3 }), 400);
    endDays(w, 0, 55);
    expect(feeRecord(w, c)).toMatchObject({ dueUsd: 10, bills: [[5, 28], [5, 56]], unpaid: 2 });
    give(599);
    endDay(w, 56);
    expect([cash(w, c), feeDueUsd(w, c), seen]).toEqual([999, 10, []]);
    give(1);
    expect(feeNextDraw(w, c)!.tonight).toEqual({ usd: 10, fd: 1_000, covered: true, lacksFd: 0 });
    endDay(w, 57);
    expect(seen).toEqual([drawn(c, 28, 2)]);
    expect([cash(w, c), feeCeased(w, c), feeRecord(w, c)!.weeksPaid]).toEqual([0, false, 2]);
  });

  it("its owner switches it off and on for its own company, stopped too; refused closed, for a company that pays none, and with the setting or the fees off", () => {
    const w = world(CASH);
    const { c } = carrier(w, "Catalpa");
    const b = brokerage(w, c, "Catalpa Freight");
    const set = (x: Company, on: boolean, ww = w) => applyAction(ww, x.id, { type: "set_fee_from_cash", on });
    expect(set(c, false)).toEqual({ ok: true });
    expect(feeNextDraw(w, c)).toMatchObject({ usd: 5, fromCashUsd: 0, fromCashFd: 0, covered: false, on: false });
    expect(feeNextDraw(w, b)).toEqual(feeNextDraw(w, c));
    const before = cash(w, c);
    endDays(w, 0, 27);
    expect([cash(w, c), feeDueUsd(w, c), feeCeased(w, c)]).toEqual([before, 5, true]);
    expect(set(c, true)).toEqual({ ok: true }); // a stopped company may
    expect(cash(w, c)).toBe(before); // the order moves no money: the day's end takes what is due
    endDay(w, 28);
    expect([before - cash(w, c), feeCeased(w, c)]).toEqual([500, false]);
    endDays(w, 29, 55);
    expect(before - cash(w, c)).toBeCloseTo(1_000, 6);
    expect(feeCeased(w, c)).toBe(false);
    // The switch travels in the world's checkpoint.
    expect(set(c, false)).toEqual({ ok: true });
    const back = decodeWorld(encodeWorld(w), { cfg: CASH, net: w.net, feeds: w.feeds }).w;
    expect(back.fees!.co[c.id]!.cashOff).toBe(true);
    expect(applyAction(w, c.id, { type: "set_fee_from_cash", on: "yes" } as unknown as Action)).toEqual({ ok: false, reason: "bad switch" });
    expect(set(b, false)).toEqual({ ok: false, reason: "this company pays no fees" });
    const shut = world(CASH);
    const gone = carrier(shut, "Catalpa Two", true).c;
    expect(feeCloseNow(shut, gone)).toBe(null);
    expect(set(gone, true, shut)).toEqual({ ok: false, reason: "the company was liquidated for unpaid fees: pay them to come back once its liquidation is over" });
    const off = world(ON);
    expect(set(carrier(off, "Deodar").c, true, off)).toEqual({ ok: false, reason: "bills aren't taken from cash" });
    expect(feeNextDraw(off, off.companies[0]!)).toBe(null);
    const none = world(OFF);
    expect(set(carrier(none, "Eucalyptus").c, true, none)).toEqual({ ok: false, reason: "there are no fees" });
  });
});

describe("the comeback's price, named and taken", () => {
  it("before the launch the FD and the wallet give exactly what feeComebackPay names, to the cent, with FD held or none", () => {
    expect(feeFdFor(world(ON), 10.21)).toBe(1021);
    for (const usd of [10.21, 0.07, 1.13, 5.29, 12.34, 7.77, 3.03, 99.99, 0.29, 0.57]) {
      for (const held of [0, 3.37, 517.43]) {
        const { w, c } = liquidated(ON);
        endDays(w, 56, 69);
        w.t = 70 * DAY + 60;
        w.fees!.co[c.id]!.owed = [[usd, 70]];
        if (held > 0) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), held, "test");
        c.usd.wallet = 1_000;
        const fd = cash(w, c);
        const p = feeComebackPay(w, c)!;
        expect(p.usd).toBe(usd);
        if (held === 0) expect(p.fromWalletUsd).toBe(usd);
        expect(pay(w, c)).toEqual({ ok: true });
        expect(money(1_000 - c.usd.wallet)).toBe(p.fromWalletUsd);
        expect(money(fd - cash(w, c))).toBe(p.fromFd);
      }
    }
  });
});

describe("a bill due, named and paid", () => {
  /** A carrier with its first bill unpaid, `held` FD in its cash and $1,000 in its wallet. */
  function stopped(cfg: EconomyConfig, held: number, to = 27) {
    const w = world(cfg);
    const { c } = carrier(w, "Tupelo", true);
    endDays(w, 0, to);
    w.t = (to + 1) * DAY + 60;
    w.ledger.post(w.t, companyAccount(c.id), "sink:test", cash(w, c) + 1_000, "test");
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), money(1_000 + held), "test");
    c.usd.wallet = 1_000;
    return { w, c };
  }

  it("the FD it holds pays first and the wallet's dollars the rest, exactly as feeBillPay names it, to the cent; a debt it has rides along", () => {
    const rows: [number, number, number][] = [[-268, 0, 5], [0, 0, 5], [3.37, 3.37, 4.97], [120, 120, 3.8], [499.99, 499.99, 0.01], [500, 500, 0], [700, 500, 0]];
    for (const [held, fromFd, fromWalletUsd] of rows) {
      const { w, c } = stopped(ON, held);
      const p = feeBillPay(w, c)!;
      expect(p).toEqual({ usd: 5, fd: 500, fromFd, fromBrokerageFd: 0, fromWalletUsd, now: true, refusal: null });
      const [burned, kept, escrow, revenue] = [w.ledger.balance("sink:buyback"), w.ledger.balance(FEES_HELD), w.token.treasury.seedEscrowUsd, w.fees!.revenueUsd];
      expect(pay(w, c)).toEqual({ ok: true });
      expect([money(1_000 - c.usd.wallet), money(held - cash(w, c))]).toEqual([fromWalletUsd, fromFd]);
      // Its FD half burned and half held; its dollars half to the launch escrow and half the studio's.
      expect(w.ledger.balance("sink:buyback") - burned + w.ledger.balance(FEES_HELD) - kept).toBeCloseTo(fromFd, 6);
      expect([w.token.treasury.seedEscrowUsd - escrow, w.fees!.revenueUsd - revenue].map((x) => Math.round(x * 1e6) / 1e6)).toEqual([fromWalletUsd / 2, fromWalletUsd / 2].map((x) => Math.round(x * 1e6) / 1e6));
      expect([feeState(w, c), feeRecord(w, c)!.weeksPaid, feeFree(w, c)]).toEqual(["paidUp", 1, true]);
      expect(feeBillPay(w, c)).toBe(null); // nothing due
    }
    // Two bills due: paid together.
    const { w, c } = stopped(applyLevers(ON, { "token.fees.liquidateAfterWeeks": 3 }), 517.43, 55);
    expect(feeBillPay(w, c)).toEqual({ usd: 10, fd: 1_000, fromFd: 517.43, fromBrokerageFd: 0, fromWalletUsd: 4.83, now: true, refusal: null });
    expect(pay(w, c)).toEqual({ ok: true });
    expect([money(c.usd.wallet), cash(w, c), feeRecord(w, c)!.weeksPaid]).toEqual([995.17, 0, 2]);
  });

  it("after the launch alike: at the pool's price, the dollars' burn share to the buyback queue", () => {
    for (const held of [-2_650, 137.21]) {
      const w = launchedWorld(ON);
      const { c } = carrier(w, "Tupelo Two", true);
      endDays(w, 0, 27);
      w.t = 28 * DAY + 60;
      w.ledger.post(w.t, companyAccount(c.id), "sink:test", cash(w, c) + 3_000, "test");
      w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 3_000 + held, "test");
      c.usd.wallet = 6;
      const p = feeBillPay(w, c)!;
      expect(p).toMatchObject({ usd: 5, fd: feeFdFor(w, 5), fromFd: Math.max(0, held), now: true });
      expect(p.fromWalletUsd).toBeCloseTo(5 - Math.max(0, held) * feePriceUsd(w), 1);
      const queue = w.token.treasury.buybackQueueUsd;
      expect(pay(w, c)).toEqual({ ok: true });
      expect([money(6 - c.usd.wallet), money(held - cash(w, c))]).toEqual([p.fromWalletUsd, p.fromFd]);
      expect(w.token.treasury.buybackQueueUsd - queue).toBeCloseTo(p.fromWalletUsd / 2, 9);
      expect(feeCeased(w, c)).toBe(false);
    }
  });

  it("refused as named: the wallet short of the rest, the other way to pay; in a wind-up its own FD pays none of it; a filing takes FD only, the bill with it", () => {
    const { w, c } = stopped(ON, 120);
    const b = brokerage(w, c, "Tupelo Freight");
    c.usd.wallet = 3.79;
    expect(feeBillPay(w, c)).toEqual({ usd: 5, fd: 500, fromFd: 120, fromBrokerageFd: 0, fromWalletUsd: 3.8, now: false, refusal: "not enough FD or dollars" });
    expect(feeBillPay(w, b)).toEqual(feeBillPay(w, c)); // a brokerage reads its carrier's
    expect(pay(w, c)).toEqual({ ok: false, reason: "not enough FD or dollars" });
    expect([cash(w, c), c.usd.wallet, feeDueUsd(w, c)]).toEqual([120, 3.79, 5]); // nothing taken
    expect(feeBillPay(w, c, "usd")).toMatchObject({ fromFd: 0, fromWalletUsd: 5, now: false, refusal: "fees are paid in FD" });
    expect(pay(w, c, {}, "usd")).toEqual({ ok: false, reason: "fees are paid in FD" });
    c.usd.wallet = 1_000;
    expect(pay(w, c, { file: true })).toEqual({ ok: false, reason: "not enough FD" });
    expect([cash(w, c), c.usd.wallet]).toEqual([120, 1_000]);
    startLiquidation(w, c);
    w.ledger.post(w.t, companyAccount(b.id), "sink:test", cash(w, b), "test"); // set-up: its brokerage holds nothing
    expect(feeBillPay(w, c)).toEqual({ usd: 5, fd: 500, fromFd: 0, fromBrokerageFd: 0, fromWalletUsd: 5, now: true, refusal: null });
    c.usd.wallet = 4.99;
    expect(feeBillPay(w, c)).toMatchObject({ fromFd: 0, fromWalletUsd: 5, now: false, refusal: "not enough FD in its brokerage or dollars" });
    expect(pay(w, c)).toEqual({ ok: false, reason: "not enough FD in its brokerage or dollars" });
    // In dollars: all of it from the wallet, whatever FD it holds.
    const usd = stopped(USD, 700);
    expect(feeBillPay(usd.w, usd.c)).toEqual({ usd: 5, fd: 500, fromFd: 0, fromBrokerageFd: 0, fromWalletUsd: 5, now: true, refusal: null });
    expect(pay(usd.w, usd.c, {}, "usd")).toEqual({ ok: true });
    expect([cash(usd.w, usd.c), usd.c.usd.wallet]).toEqual([700, 995]);
    // Closed for fees (its comeback is feeComebackPay's) and with the fees off: null.
    const shut = liquidated(ON);
    expect([feeBillPay(shut.w, shut.c), feeBillPay(world(OFF), shut.c)]).toEqual([null, null]);
  });
});

describe("the token's launch and the fees", () => {
  const run = (w: World, toDay: number) => {
    while (w.t < toDay * DAY) stepHour(w);
  };

  /** The seed company's bid and the launch, at the start of `day`. */
  function launchOn(w: World, day: number): void {
    w.t = day * DAY + 60;
    const seed = formCompany(w, { name: "Seed", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false });
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(seed.id), 200_000, "test");
    seed.milesTotal = 1_000;
    seed.usd.wallet = 1_000;
    expect(applyAction(w, seed.id, { type: "bid_auction", usd: 1_000 })).toEqual({ ok: true });
    launchToken(w);
  }

  /** A world whose token launches at the midnight that starts `day`, the weekly bill taken from the cash, paid either way; a company of the game's bids for the opening auction. */
  function launchesOn(day: number, ends = true): World {
    const w = world(applyLevers(CASH, { "token.fees.launchEndsBetaPaid": ends, "token.fees.payIn": "either", "token.betaYears": day / LIVE.time.daysPerSeason, "token.launch.auction.reservePriceUsd": 0.01, "token.launch.auction.trancheFd": 100_000 }));
    const seed = formCompany(w, { name: "Seed", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false });
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(seed.id), 200_000, "test");
    seed.milesTotal = 1_000;
    seed.usd.wallet = 1_000;
    expect(applyAction(w, seed.id, { type: "bid_auction", usd: 1_000 })).toEqual({ ok: true });
    return w;
  }
  const spend = (w: World, c: Company) => w.ledger.post(w.t, companyAccount(c.id), "sink:test", Math.max(0, cash(w, c)), "test");

  it("the next bill's reads count no credit paid in FD for a bill of the launch's midnight or later, credit paid in dollars as ever, and that midnight does what they name", () => {
    // The bill falls due on day 28: at the launch's midnight, after it, and the day before it; and with launchEndsBetaPaid off.
    for (const [launch, kept, ends] of [[28, false, true], [21, false, true], [29, true, true], [28, true, false]] as const) {
      const w = launchesOn(launch, ends);
      const [short, rich, usd] = ["Aspen", "Beech", "Cedar"].map((n) => carrier(w, n, true).c) as [Company, Company, Company];
      usd.usd.wallet = 100;
      for (const c of [short, rich]) expect(pay(w, c, { prepayWeeks: 1 })).toEqual({ ok: true });
      expect(pay(w, usd, { prepayWeeks: 1 }, "usd")).toEqual({ ok: true });
      while (w.t < Math.min(launch, 28) * DAY - 60) stepHour(w); // an hour before that midnight
      for (const c of [short, usd]) spend(w, c);
      const left = kept ? 0 : 5;
      for (const c of [short, rich, usd]) {
        const asks = c === usd ? 0 : left;
        expect([launch, feeRecord(w, c)!.credit, feeNextDue(w, c)]).toEqual([launch, 5, { day: 28, usd: asks, overdue: false }]);
        expect(feeNextDraw(w, c)).toMatchObject({ day: 28, usd: 5, fromCreditUsd: 5 - asks, fromCashUsd: asks, covered: asks === 0 || c === rich });
        expect([feeCreditCover(w, c)!.comingLeftUsd, feeState(w, c)]).toEqual([asks, asks > 0 && launch === 28 ? "dueSoon" : "paidUp"]); // due within a real day
      }
      const drew: GameEvent[] = [];
      w.listener = (e) => void (e.kind === "feePaidFromCash" && drew.push(e));
      while (w.t < 28 * DAY - 60) stepHour(w);
      spend(w, short); // set-up: it stays without cash
      run(w, 28);
      expect(w.token.launchDay).toBe(launch === 29 ? null : launch);
      expect(drew.map((e) => (e.kind === "feePaidFromCash" ? [e.companyId, e.dueDay, e.usd, e.creditUsd] : e))).toEqual(kept ? [] : [[rich.id, 28, 5, 0]]);
      expect([short, rich, usd].map((c) => [feeDueUsd(w, c), feeCeased(w, c), feeRecord(w, c)!.credit])).toEqual([[left, !kept, 0], [0, false, 0], [0, false, 0]]);
    }
  });

  it("feeCreditCover: the first bill the credit wouldn't pay in full, the coming one on the week's peak trucks and later ones on today's, what is left of the coming one, and whether the launch ends it", () => {
    // Five trucks at a day's end of the week, two of them gone since: the coming bill is $6, the ones after it $5.
    const w = launchesOn(300);
    const { c } = carrier(w, "Dogwood");
    c.usd.wallet = 100;
    expect(pay(w, c, { file: true })).toEqual({ ok: true });
    const extra = [1, 2, 3, 4].map(() => van(w, c));
    run(w, 3);
    for (const t of extra.slice(2)) gone(w, t);
    expect([feeWeekBill(w, c)!.peak.usd, feeWeekBill(w, c)!.today.usd]).toEqual([6, 5]);
    const b = brokerage(w, c, "Dogwood Freight");
    const reads = (more?: number) => feeCreditCover(w, c, more);
    expect(reads()).toEqual({ day: 28, comingLeftUsd: 6, launchEnds: false });
    expect(reads(5)).toEqual({ day: 28, comingLeftUsd: 1, launchEnds: false });
    expect(reads(5.99)).toEqual({ day: 28, comingLeftUsd: 0.01, launchEnds: false });
    expect(reads(6)).toEqual({ day: 56, comingLeftUsd: 0, launchEnds: false });
    expect(reads(10)).toEqual({ day: 56, comingLeftUsd: 0, launchEnds: false }); // two of today's bills don't pay two weeks
    expect(reads(11)).toEqual({ day: 84, comingLeftUsd: 0, launchEnds: false });
    expect(pay(w, c, { prepayWeeks: 2 })).toEqual({ ok: true });
    expect([reads(), feeCreditCover(w, b), reads(1)]).toEqual([{ day: 56, comingLeftUsd: 0, launchEnds: false }, reads(), { day: 84, comingLeftUsd: 0, launchEnds: false }]);
    expect(applyAction(w, c.id, { type: "set_fee_from_cash", on: false })).toEqual({ ok: true });
    run(w, 55);
    expect([feeState(w, c), feeCredit(w, c)!.usd]).toEqual(["dueSoon", 4]);
    run(w, 56);
    expect([feeState(w, c), feeDueUsd(w, c)]).toEqual(["stopped", 1]); // the day named
    expect(reads()).toEqual({ day: 84, comingLeftUsd: 5, launchEnds: false }); // the bill unpaid isn't counted

    // The token launches on day 60, between the second bill and the third. FD credit never reaches past it, dollar credit does.
    const v = launchesOn(60);
    const [fd, usd, both] = ["Elder", "Fir", "Ginkgo"].map((n) => carrier(v, n, true).c) as [Company, Company, Company];
    for (const x of [fd, usd, both]) x.usd.wallet = 100;
    const at = (x: Company, more = 0, inn?: "usd" | "fd") => feeCreditCover(v, x, more, inn);
    expect([at(fd, 25), at(fd, 25, "usd")]).toEqual([{ day: 84, comingLeftUsd: 0, launchEnds: true }, { day: 168, comingLeftUsd: 0, launchEnds: false }]);
    expect(at(fd, 10)).toEqual({ day: 84, comingLeftUsd: 0, launchEnds: false }); // used up by then
    expect(at(fd, 12)).toEqual({ day: 84, comingLeftUsd: 0, launchEnds: false }); // the $2 left wouldn't have paid that bill
    expect(pay(v, fd, { prepayWeeks: 5 })).toEqual({ ok: true });
    expect(pay(v, usd, { prepayWeeks: 5 }, "usd")).toEqual({ ok: true });
    expect(pay(v, both, { prepayWeeks: 3 })).toEqual({ ok: true });
    expect(pay(v, both, { prepayWeeks: 1 }, "usd")).toEqual({ ok: true });
    const named = [fd, usd, both].map((x) => at(x));
    expect(named).toEqual([{ day: 84, comingLeftUsd: 0, launchEnds: true }, { day: 168, comingLeftUsd: 0, launchEnds: false }, { day: 112, comingLeftUsd: 0, launchEnds: true }]);
    for (const x of [fd, usd, both]) expect(applyAction(v, x.id, { type: "set_fee_from_cash", on: false })).toEqual({ ok: true });
    const stops = new Map<number, number>();
    for (let day = 1; day <= 168; day++) {
      run(v, day);
      for (const x of [fd, usd, both]) if (feeCeased(v, x) && !stops.has(x.id)) stops.set(x.id, day);
    }
    expect([fd, usd, both].map((x) => stops.get(x.id))).toEqual(named.map((x) => x!.day)); // each stops the day named

    // More than the room left to pay ahead counts as the room: twelve of today's bills less the credit held.
    const roomy = launchesOn(5_000);
    const { c: h } = carrier(roomy, "Hornbeam", true);
    for (const credit of [0, 10]) {
      if (credit > 0) expect(pay(roomy, h, { prepayWeeks: 2 })).toEqual({ ok: true });
      const room = feePrepayRoom(roomy, h)!.usd;
      expect(room).toBe(60 - credit);
      for (const inn of ["fd", "usd"] as const) {
        const full = feeCreditCover(roomy, h, room, inn);
        expect(full).toEqual({ day: 28 * 13, comingLeftUsd: 0, launchEnds: false });
        for (const more of [room + 5, 1e5, 1e17, Infinity]) expect([more, feeCreditCover(roomy, h, more, inn)]).toEqual([more, full]);
      }
      expect(feeCreditCover(roomy, h, NaN)).toEqual(feeCreditCover(roomy, h));
    }

    // Being wound up: the bills after its restart; barred for good, none. With the fees off, none.
    const y = world(ON);
    const { c: d } = carrier(y, "Hazel", true);
    expect(pay(y, d, { prepayWeeks: 2 })).toEqual({ ok: true });
    run(y, 10);
    y.t += 60;
    startLiquidation(y, d);
    const back = 10 + y.cfg.insolvency.restartAfterDays;
    for (const day of [10, 11, 20]) {
      run(y, day);
      expect([day, feeCreditCover(y, d), feeCreditCover(y, d, 5)!.day]).toEqual([day, { day: back + 3 * K.weekDays, comingLeftUsd: 0, launchEnds: false }, back + 4 * K.weekDays]);
    }
    const z = world(ON);
    const { c: e } = carrier(z, "Juniper", true);
    run(z, 1);
    revoke(z, e, "Unsatisfactory.", PERMANENT_BAR);
    expect([feeCreditCover(z, e, 5), feeCreditCover(world(OFF), e, 5)]).toEqual([null, null]);
  });

  it("the haul pot's whole balance is counted spend-only at the launch, and a payout after it is spend-only at the payee", () => {
    const { w } = liquidated(ON);
    const { c: paid, truck } = carrier(w, "Rowan");
    endDays(w, 56, 69); // the closed company is shut and forfeits
    const pot = w.ledger.balance(HAUL_POT);
    expect(pot).toBeGreaterThan(1_000);
    expect(w.fees!.potLockedFd).toBeLessThan(pot - 1);
    launchOn(w, 70);
    expect(w.ledger.balance(HAUL_POT)).toBe(pot);
    expect(w.fees!.potLockedFd).toBe(pot);
    for (let d = 0; d < 7; d++) dailyAllowance(w, 70 + d);
    noteDelivery(w, paid, truck, load(w), false); // the period's miles
    for (let d = 7; d < 14; d++) dailyAllowance(w, 70 + d);
    const acct = companyAccount(paid.id);
    const [had, locked] = [cash(w, paid), w.ledger.locked(acct)];
    noteDelivery(w, paid, truck, load(w), false);
    const got = cash(w, paid) - had;
    expect(got).toBeGreaterThan(0);
    expect(w.ledger.locked(acct) - locked).toBeCloseTo(got, 6);
  });

  it("opening-auction FD landing in a company shut for fees is kept shutAuctionGraceDays: a comeback in them pays from it, and after them it is forfeited", () => {
    const w = world(ON);
    const { c } = carrier(w, "Wisteria", true);
    const { c: d } = carrier(w, "Yew", true);
    for (const x of [c, d]) {
      x.usd.wallet = 100;
      expect(applyAction(w, x.id, { type: "bid_auction", usd: 100 })).toEqual({ ok: true });
    }
    endDays(w, 0, 69);
    expect([feeRecord(w, c)!.shut, feeRecord(w, d)!.shut]).toEqual([true, true]);
    launchOn(w, 70);
    const got = cash(w, c);
    expect(got).toBeGreaterThan(1_000);
    expect(cash(w, d)).toBeCloseTo(got, 2);
    expect(feeRecord(w, c)!.held).toEqual({ fd: money(got), until: 70 + K.shutAuctionGraceDays });
    const last = 70 + K.shutAuctionGraceDays - 1;
    endDays(w, 70, last - 1);
    expect([cash(w, c), cash(w, d)]).toEqual([got, got]);
    // The comeback on the grace's last day pays from it.
    w.t = last * DAY + 600;
    c.usd.wallet = 0;
    const p = feeComebackPay(w, c)!;
    expect(p).toMatchObject({ fromFd: p.fd, fromWalletUsd: 0, now: true });
    expect(pay(w, c)).toEqual({ ok: true });
    expect(cash(w, c)).toBeCloseTo(got - p.fd, 6);
    expect(feeRecord(w, c)!.held).toBeUndefined();
    // The other forfeits all it holds at the end of the grace's last day.
    endDay(w, last);
    expect(cash(w, d)).toBeLessThan(0.01);
    expect(feeRecord(w, d)!.held).toBeUndefined();
  });

  it("landing in a company closed and not yet shut, and in the brokerage wound up with it, the days count from the shut", () => {
    const w = world(ON);
    const { c } = carrier(w, "Zelkova", true);
    const b = brokerage(w, c, "Zelkova Freight");
    for (const x of [c, b]) {
      x.usd.wallet = 100;
      expect(applyAction(w, x.id, { type: "bid_auction", usd: 100 })).toEqual({ ok: true });
    }
    endDays(w, 0, 59);
    expect([feeRecord(w, c)!.closed, feeRecord(w, c)!.shut]).toEqual([true, false]);
    const before = cash(w, b);
    launchOn(w, 60);
    const got = cash(w, b) - before;
    expect(got).toBeGreaterThan(1_000);
    expect([feeRecord(w, c)!.held, feeRecord(w, c)!.broHeld]).toEqual([{ fd: money(got), until: null }, { fd: money(got), until: null }]);
    endDays(w, 60, 69);
    expect(feeRecord(w, c)).toMatchObject({ shut: true, held: { until: 70 + K.shutAuctionGraceDays }, broHeld: { until: 70 + K.shutAuctionGraceDays } });
    expect([cash(w, c), cash(w, b)].map(money)).toEqual([money(got), money(got)]);
    endDays(w, 70, 70 + K.shutAuctionGraceDays - 2);
    expect([cash(w, c), cash(w, b)].map(money)).toEqual([money(got), money(got)]);
    endDay(w, 70 + K.shutAuctionGraceDays - 1);
    expect(Math.max(cash(w, c), cash(w, b))).toBeLessThan(0.01);
  });

  it("landing at the midnight that closes a company for fees, it is kept the same way, the days from the shut, its brokerage's too; a company that midnight doesn't close holds none", () => {
    // The world launches at the end of day 55, the midnight a second bill unpaid closes a company.
    for (const fromCash of [false, true]) {
      const w = world(applyLevers(fromCash ? CASH : ON, { "token.betaYears": 56 / LIVE.time.daysPerSeason }));
      const { c } = carrier(w, "Zelkova Three", true);
      const b = brokerage(w, c, "Zelkova Three Freight");
      const { c: paid } = carrier(w, "Rowan Two", true);
      const seed = formCompany(w, { name: "Seed", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false });
      for (const x of [c, b, paid, seed]) {
        x.usd.wallet = 100;
        expect(applyAction(w, x.id, { type: "bid_auction", usd: 100 })).toEqual({ ok: true });
      }
      expect(pay(w, paid, { prepayWeeks: 4 })).toEqual({ ok: true });
      const empty = (x: Company) => {
        const fd = cash(w, x);
        if (fd > 0) w.ledger.post(w.t, companyAccount(x.id), "sink:test", fd, "test");
        else w.ledger.post(w.t, "faucet:starting_grant", companyAccount(x.id), -fd, "test");
      };
      const got = new Map<number, number>();
      const post = w.ledger.post.bind(w.ledger);
      w.ledger.post = ((t: number, from: string, to: string, fd: number, ref: string, ...rest: []) => {
        if (ref.startsWith("auction:")) got.set(Number(ref.slice(8)), fd);
        return post(t, from, to, fd, ref, ...rest);
      }) as typeof w.ledger.post;
      while (w.t < 56 * DAY) {
        if (w.t === 27 * DAY || w.t === 55 * DAY + 23 * 60) empty(c);
        stepHour(w);
      }
      expect([w.token.launchDay, got.get(c.id)! > 1_000]).toEqual([56, true]);
      expect([w.fees!.landed, feeRecord(w, paid)!.held, feeRecord(w, paid)!.closed, got.get(paid.id)! > 1_000]).toEqual([undefined, undefined, false, true]);
      if (fromCash) {
        // Taken from its cash, the auction's FD pays what is due that midnight: nothing closes it and nothing is held.
        expect(feeRecord(w, c)).toMatchObject({ closed: false, dueUsd: 0, weeksPaid: 2 });
        expect([feeRecord(w, c)!.held, feeRecord(w, c)!.broHeld]).toEqual([undefined, undefined]);
        continue;
      }
      expect(feeRecord(w, c)).toMatchObject({ closed: true, shut: false, held: { fd: money(got.get(c.id)!), until: null }, broHeld: { fd: money(got.get(b.id)!), until: null } });
      while (!feeRecord(w, c)!.shut && w.t < 100 * DAY) stepHour(w);
      const shutDay = Math.floor(w.t / DAY) - 1; // its last day of the liquidation
      expect(feeRecord(w, c)).toMatchObject({ shut: true, held: { until: shutDay + 1 + K.shutAuctionGraceDays }, broHeld: { until: shutDay + 1 + K.shutAuctionGraceDays } });
      run(w, shutDay + K.shutAuctionGraceDays);
      expect([cash(w, c), cash(w, b)].map((x) => x > 1_000)).toEqual([true, true]);
      run(w, shutDay + K.shutAuctionGraceDays + 1);
      expect([feeRecord(w, c)!.held, feeRecord(w, c)!.broHeld, Math.max(cash(w, c), cash(w, b)) < 0.01]).toEqual([undefined, undefined, true]);
    }
  });

  it("with launchEndsBetaPaid, what was paid ahead in FD ends at the launch: the credit, Pro's weeks past the one running and the filing; the trucks it runs stay", () => {
    const cfg = applyLevers(ON, { "token.pro.enabled": true, "token.fees.payIn": "either" });
    for (const ends of [true, false]) {
      const w = world(applyLevers(cfg, { "token.fees.launchEndsBetaPaid": ends }));
      const { c: a } = carrier(w, "Hazel");
      const { c: b } = carrier(w, "Ilex");
      expect(pay(w, a, { file: true })).toEqual({ ok: true });
      expect(applyAction(w, a.id, { type: "pay_fee", in: "fd", prepayWeeks: 12, pro: true })).toEqual({ ok: true });
      for (let i = 0; i < 3; i++) van(w, a); // four trucks: one past the limit before filing
      b.usd.wallet = 1_000;
      expect(pay(w, b, { file: true }, "usd")).toEqual({ ok: true });
      expect(pay(w, b, { prepayWeeks: 4 }, "usd")).toEqual({ ok: true });
      const [credit, proTo] = [feeCredit(w, b)!.usd, a.pro!.paidThrough];
      expect(proTo).toBeGreaterThan(40 * DAY);
      endDays(w, 0, 9);
      launchOn(w, 10);
      expect(feeCredit(w, b)!.usd).toBe(credit); // paid in dollars: it stays
      expect(feeFree(w, b)).toBe(false);
      if (ends) {
        expect(feeCredit(w, a)!.usd).toBe(0);
        expect(proStatus(w, a)).toMatchObject({ active: true, kind: "paid", paidThrough: 28 * DAY });
        expect([feeFree(w, a), feeTruckLimit(w, a)]).toEqual([true, K.includedTrucks]);
        expect(feeAuthority(w, a)).toEqual({ usd: K.authorityUsd, principalUsd: K.authorityUsd, sinceDay: 10 });
        expect(feeTruckRefusal(w, a)).not.toBe(null);
        w.ledger.post(w.t, "faucet:starting_grant", companyAccount(a.id), 100, "test");
        expect(applyAction(w, a.id, { type: "sell_fd", fd: 10 })).toEqual({ ok: false, reason: "file your authority first: FD can be sold only once it's filed" });
      } else {
        expect(feeCredit(w, a)!.usd).toBeGreaterThan(50);
        expect(a.pro!.paidThrough).toBe(proTo);
        expect(feeFree(w, a)).toBe(false);
      }
      // The four trucks it runs are not parked for the limit.
      expect(truckCap(w, a, false)).toBeGreaterThanOrEqual(4);
      for (let day = 10; day <= 10 + w.cfg.token.staking.graceDays + 2; day++) {
        w.t = day * DAY + 600;
        dailyStaking(w);
      }
      expect(w.trucksByCompany.get(a.id)!.filter((t) => t.status === "parked")).toEqual([]);
    }
  });
});

describe("the weekly contract round and a carrier stopped for a fee", () => {
  const base = (c: Company): Contract => ({ id: 0, carrierId: c.id, origin: lane.origin, dest: lane.dest, laneId: lane.id, equipment: "van", originPlace: PLACE_OF_HUB[lane.origin]!, destPlace: PLACE_OF_HUB[lane.dest]!, ratePerMile: 2, loadsPerWeek: 1, startDay: 0, endDay: 200, offerExpiresDay: 200, tendered: 0, accepted: 0, acceptance: 1, cut: false, status: "active", stakeFd: 0 });
  const NO_DIRECT = applyLevers(ON, { "contracts.direct.enabled": false, "contracts.maxPerCompany": 10 });

  it("signs no offer for it, offers it no new term and no new contract; paid up, the same carrier is signed, renewed and offered", () => {
    for (const stopped of [true, false]) {
      const w = world(NO_DIRECT);
      const { c } = carrier(w, "Juniper");
      c.orders.push({ kind: "contracts", acceptOffers: true, spotAbovePct: null, maxDeadheadMi: 300 });
      const notes: string[] = [];
      w.listener = (e) => void (e.kind === "notice" && e.companyId === c.id && notes.push(e.text));
      endDays(w, 0, 27);
      if (!stopped) expect(pay(w, c)).toEqual({ ok: true });
      expect(feeCeased(w, c)).toBe(stopped);
      const offered: Contract = { ...base(c), id: w.nextContractId++, status: "offered" };
      const ending: Contract = { ...base(c), id: w.nextContractId++, endDay: 28 };
      w.contracts.push(offered, ending);
      for (let wk = 0; wk < 12; wk++) {
        w.t = (28 + 7 * wk) * DAY + 60;
        weeklyContracts(w);
      }
      const later = w.contracts.filter((k) => k.carrierId === c.id && k.id > ending.id);
      if (stopped) {
        expect([offered.status, ending.status, later]).toEqual(["offered", "ended", []]);
        expect(notes).toContain(`Your ${w.net.hubs[lane.origin]!.id}→${w.net.hubs[lane.dest]!.id} van contract ended. The shipper won't offer a new term while a fee is due.`);
      } else {
        expect([offered.status, ending.status]).toEqual(["active", "ended"]);
        expect(later.some((k) => k.laneId === ending.laneId && k.loadsPerWeek === ending.loadsPerWeek)).toBe(true); // the new term
        expect(later.length).toBeGreaterThan(1); // and new offers
      }
    }
  });

  it("standing's dedicated lane is not offered to it; paid up, it is", () => {
    for (const stopped of [true, false]) {
      const w = world(NO_DIRECT);
      const { c } = carrier(w, "Kapok");
      endDays(w, 0, 27);
      if (!stopped) expect(pay(w, c)).toEqual({ ok: true });
      c.standing = { [c.homeHub]: { tier: 10, days: [], lastLoadT: w.t, trend: [], log: [], lanes: [lane.id * 4, lane.id * 4] } };
      w.t = 28 * DAY + 60;
      weeklyContracts(w);
      expect(w.contracts.some((k) => k.carrierId === c.id && k.dedicated === true)).toBe(!stopped);
    }
  });
});

describe("a shut company that owes paper", () => {
  it("forfeits what it holds over the paper it owes, and keeps that much for it", () => {
    const w = world(ON);
    const { c } = carrier(w, "Hornbeam", true);
    const { c: other } = carrier(w, "Ash");
    bill(w, { payer: c.id, payee: other, amountFd: 2_000, ref: "test" });
    expect(w.receivables.filter((r) => r.payer === c.id).length).toBe(1);
    endDays(w, 0, 69);
    expect(feeRecord(w, c)!.shut).toBe(true);
    expect(cash(w, c)).toBeCloseTo(2_000, 2);
    expect(w.ledger.balance(HAUL_POT)).toBeGreaterThan(100_000);
  });
});

describe("where the money can come from: what the company holds", () => {
  it("reads its stake, its Equipment Finance deposit, each pool deposit and the rest of its airdrop as their orders bring them", () => {
    const cfg = applyLevers(ON, { "token.airdrop.logbook.enabled": false, "token.payment.factoring.contract.enabled": false });
    const w = world(cfg);
    const { c } = carrier(w, "Larch Two");
    c.milesTotal = 1_000;
    const seed = formCompany(w, { name: "Seed", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false });
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(seed.id), 200_000, "test");
    seed.milesTotal = 1_000;
    seed.usd.wallet = 1_000;
    expect(applyAction(w, seed.id, { type: "bid_auction", usd: 1_000 })).toEqual({ ok: true });
    launchToken(w);
    expect(c.airdrop?.weeksLeft).toBeGreaterThan(0);
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 50_000, "test");
    for (const a of [
      { type: "stake_fd", fd: 2_000 },
      { type: "deposit_finance", amountFd: 3_000 },
      { type: "deposit_pool", line: "insurance", amountFd: 4_000 },
    ] as const)
      expect(applyAction(w, c.id, a)).toEqual({ ok: true });
    endDays(w, 0, 27);
    expect(feeCeased(w, c)).toBe(true);
    w.t = 28 * DAY + 60;
    const from = feeMoneyFrom(w, c)!;
    const left = c.airdrop!.totalFd - c.airdrop!.unlockedFd - c.airdrop!.forfeitedFd;
    expect(from).toMatchObject({
      stake: { fd: 2_000, day: 28 + w.cfg.token.staking.exitDays, nowFd: 2_000 * (1 - w.cfg.token.staking.instantHaircut) },
      stakeComing: null,
      financeFd: 3_000,
      pools: [{ line: "insurance", fd: 4_000, day: 28 + w.cfg.token.pools.exitDays }],
      poolsComing: null,
      airdrop: { fd: money(left * (1 - w.cfg.token.airdrop.instantClaimHaircut)), day: w.token.ceiling.holding ? null : 28 },
    });
    const gain = (a: Action) => {
      const before = cash(w, c);
      expect(applyAction(w, c.id, a)).toEqual({ ok: true });
      return cash(w, c) - before;
    };
    // The stake: half to the exit queue, the other half now less the haircut.
    expect(gain({ type: "unstake_fd", fd: 1_000, instant: false })).toBe(0);
    expect(feeMoneyFrom(w, c)).toMatchObject({ stake: { fd: 1_000, nowFd: 750 }, stakeComing: { fd: 1_000, day: from.stake.day } });
    expect(gain({ type: "unstake_fd", fd: 1_000, instant: true })).toBeCloseTo(750, 6);
    expect(gain({ type: "withdraw_finance", amountFd: from.financeFd })).toBeCloseTo(from.financeFd, 6);
    expect(gain({ type: "withdraw_pool", line: "insurance", amountFd: 4_000 })).toBe(0);
    expect(feeMoneyFrom(w, c)).toMatchObject({ pools: [], poolsComing: { fd: 4_000, day: from.pools[0]!.day } });
    expect(gain({ type: "claim_airdrop_now" })).toBeCloseTo(from.airdrop.fd, 2);
    expect(feeMoneyFrom(w, c)).toMatchObject({ stake: { fd: 0 }, financeFd: 0, pools: [], airdrop: { fd: 0 } });
  });
});

describe("a company stopped for a fee and in debt past the insolvency limit", () => {
  const EITHER = applyLevers(ON, { "token.fees.payIn": "either" });
  const owes = (w: World, c: Company, fd: number) => w.ledger.post(w.t, companyAccount(c.id), "sink:fuel", cash(w, c) + fd, "test"); // set-up: its cash at -fd
  const run = (w: World, toDay: number) => {
    while (w.t < toDay * DAY) stepHour(w);
  };

  /** Set-up: a company's cash at `fd`. */
  const setCash = (w: World, x: Company, fd: number) => {
    w.ledger.post(w.t, companyAccount(x.id), "sink:test", cash(w, x) + 100_000, "test");
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(x.id), 100_000 + fd, "test");
  };

  it("the insolvency count runs through the stop as for a company not stopped, its brokerage's too: paying the bill early, late or not at all changes neither the count nor the day of the wind-up", () => {
    const wallet = (x: Company) => (x.usd.wallet = 100);
    // Set-up: the days its cash and its brokerage's are put beyond the limit or back above it, and the counts at the checks after.
    for (const { debts, checks, woundUp } of [
      { debts: [[22, -50_000]], checks: [[28, 1], [35, 2], [42, 3], [49, 4]], woundUp: 49 },
      { debts: [[22, -50_000], [36, 5_000], [43, -50_000]], checks: [[28, 1], [35, 2], [42, 0], [49, 1]], woundUp: null },
      { debts: [[29, -50_000]], checks: [[28, 0], [35, 1], [42, 2], [49, 3], [56, 4]], woundUp: 56 },
    ] as const) {
      for (const pays of ["ahead", "early", "late", "never"] as const) {
        const w = world(EITHER);
        const { c } = carrier(w, "Sorrel", true);
        const b = brokerage(w, c, "Sorrel Freight", 1_000);
        wallet(c);
        if (pays === "ahead") expect(pay(w, c, { prepayWeeks: 4 }, "usd")).toEqual({ ok: true }); // no bill stops it
        const at = pays === "early" ? 28 : 45;
        const seen: [number, number, number][] = [];
        for (let day = 1; day <= checks.at(-1)![0]; day++) {
          run(w, day);
          for (const [d, fd] of debts) if (d === day) [c, b].forEach((x) => setCash(w, x, fd));
          if (day % 7 === 0 && day >= checks[0][0]) seen.push([day, c.weeksInDebt, b.weeksInDebt]);
          const stopped = day >= 28 && (pays === "never" || (pays !== "ahead" && day <= at));
          expect([day, feeCeased(w, c), feeCeased(w, b)]).toEqual([day, stopped || (day === 56 && pays !== "ahead"), stopped || (day === 56 && pays !== "ahead")]);
          if (day === at && (pays === "early" || pays === "late")) expect(pay(w, c, {}, "usd")).toEqual({ ok: true });
        }
        expect([pays, seen]).toEqual([pays, checks.map(([d, n]) => [d, n, n])]);
        expect([pays, c.liquidatingSince, b.liquidatingSince, feeRecord(w, c)!.closed]).toEqual([pays, woundUp, woundUp, false]);
      }
    }
  });

  it("its bill stays due through a wind-up for debts that starts in the stop, and through the restart, until it is paid; a week that ends as it starts is added", () => {
    // In debt from day 22: wound up at the check of day 49. From day 29: at that of day 56, its second bill's own midnight.
    for (const [from, woundUp, bills] of [[22, 49, [[5, 28]]], [29, 56, [[5, 28], [5, 56]]]] as const) {
      const w = world(EITHER);
      const { c, truck } = carrier(w, "Sorrel Three", true);
      c.usd.wallet = 100;
      run(w, from);
      setCash(w, c, -50_000);
      run(w, woundUp);
      expect([c.liquidatingSince, feeRecord(w, c)!.closed]).toEqual([woundUp, false]);
      const due = 5 * bills.length;
      const back = woundUp + w.cfg.insolvency.restartAfterDays;
      const still = { dueUsd: due, bills, unpaid: bills.length, weeksPaid: 0, closed: false };
      for (let day = woundUp; day <= back + 3; day++) {
        run(w, day);
        expect([day, c.liquidatingSince]).toEqual([day, day < back ? woundUp : null]);
        expect(feeRecord(w, c)).toMatchObject(still);
        expect([feeState(w, c), feeDueUsd(w, c), feeOwed(w, c)!.windUp]).toEqual(["stopped", due, day < back]);
      }
      // Restarted with its debt written off and the bill still due: it books nothing until the bill is paid.
      const hauls = (x: Truck, l: Load) => applyAction(w, c.id, { type: "book_load", truckId: x.id, loadId: l.id });
      const lorry = truck.status === "retired" ? w.trucksByCompany.get(c.id)!.find((t) => t.status !== "retired")! : truck;
      expect(cash(w, c)).toBeGreaterThan(-w.cfg.insolvency.debtLimitFd);
      expect([hauls(lorry, load(w)), c.weeksInDebt]).toEqual([{ ok: false, reason: "a fee is due: pay it first" }, 0]);
      expect(pay(w, c, {}, "usd")).toEqual({ ok: true });
      expect(c.usd.wallet).toBe(100 - due);
      expect(feeRecord(w, c)).toMatchObject({ dueUsd: 0, bills: [], unpaid: 0, weeksPaid: bills.length });
      expect([feeState(w, c), feeCeased(w, c)]).toEqual(["paidUp", false]);
    }
  });

  it("its brokerage back within its debt limit may send it money from the next weekly check on, and not before; from then any amount, and the other refusals stay", () => {
    const w = world(ON);
    const { c } = carrier(w, "Sorrel Two", true);
    const b = brokerage(w, c, "Sorrel Two Freight", 100_000);
    expect(applyAction(w, b.id, { type: "stake_fd", fd: w.cfg.token.staking.roles.broker })).toEqual({ ok: true }); // its bond
    const send = (fd: number) => applyAction(w, b.id, { type: "transfer_capital", fd });
    const reads = () => [b.weeksInDebt, feeCeased(w, b), capitalHeld(w, b), feeMoneyFrom(w, c)!.brokerageFd];
    const overdue = "the company was past the debt limit at its last weekly check";
    run(w, 27);
    setCash(w, b, -w.cfg.insolvency.debtLimitFd - 1_000);
    run(w, 28); // the weekly check counts it, then its carrier's bill stops both
    expect(reads()).toEqual([1, true, overdue, 0]);
    setCash(w, b, 5_000);
    for (let day = 28; day < 35; day++) {
      run(w, day);
      expect([day, ...reads()]).toEqual([day, 1, true, overdue, 0]);
      expect(send(100)).toEqual({ ok: false, reason: overdue });
    }
    run(w, 35);
    setCash(w, b, 5_000);
    const most = Math.floor((5_000 / (1 + w.cfg.brokerage.transferFeePct)) * 100) / 100;
    expect(reads()).toEqual([0, true, null, most]);
    const had = cash(w, c);
    expect(send(4_000)).toEqual({ ok: true }); // eight times the bill due
    expect(cash(w, c) - had).toBeCloseTo(4_000, 6);
    // Under its stake, or being wound up, it may not.
    b.tierGraceDay = 40;
    expect(send(100)).toEqual({ ok: false, reason: "the company is below its minimum stake" });
    b.tierGraceDay = null;
    startLiquidation(w, b);
    expect(send(100)).toEqual({ ok: false, reason: "the company is being liquidated" });
  });

  it("closed for fees, its count and its brokerage's stay where they were until the comeback, which starts both at 0", () => {
    const w = world(ON);
    const { c } = carrier(w, "Sorrel Four", true);
    const b = brokerage(w, c, "Sorrel Four Freight", 1_000);
    c.usd.wallet = 100;
    run(w, 43);
    for (const x of [c, b]) setCash(w, x, -50_000);
    run(w, 56); // the second check in debt, then its second bill unpaid closes it
    expect(feeRecord(w, c)).toMatchObject({ closed: true, unpaid: 2 });
    const reads = () => [c.weeksInDebt, b.weeksInDebt, c.liquidatingSince, b.liquidatingSince];
    expect(reads()).toEqual([2, 2, 56, 56]);
    for (let day = 63; day <= 98; day += 7) {
      run(w, day);
      expect([day, ...reads()]).toEqual([day, 2, 2, 56, 56]);
      expect(Math.max(cash(w, c), cash(w, b))).toBeLessThan(-w.cfg.insolvency.debtLimitFd);
    }
    expect(feeRecord(w, c)).toMatchObject({ closed: true, shut: true });
    expect(pay(w, c)).toEqual({ ok: true });
    expect(reads()).toEqual([0, 0, null, null]);
    run(w, 105); // its debts kept, the checks count again
    expect(reads()).toEqual([1, 1, null, null]);
  });

  it("no wind-up for debts clears a bill: the one unpaid when it starts and the one whose week ends that day stand until pay_fee pays them", () => {
    // A bill already unpaid, the wind-up for debts or with its authority revoked for 90 days.
    for (const revoked of [false, true]) {
      const w = world(EITHER);
      const { c } = carrier(w, "Tansy", true);
      run(w, 40);
      expect(feeRecord(w, c)!.bills).toEqual([[5, 28]]);
      owes(w, c, 50_000);
      if (revoked) revoke(w, c, "Unsatisfactory.", 90);
      else startLiquidation(w, c);
      const back = 40 + (revoked ? 90 : w.cfg.insolvency.restartAfterDays);
      const writtenOff = w.ledger.totals.get("faucet:bankruptcy_writeoff") ?? 0;
      run(w, back - 1);
      expect([c.liquidatingSince, feeState(w, c), feeRecord(w, c)!.next]).toEqual([40, "stopped", back + K.weekDays]);
      run(w, back + 1);
      expect([c.liquidatingSince, c.authority.status, cash(w, c) > -5_000]).toEqual([null, "active", true]);
      expect(w.ledger.totals.get("faucet:bankruptcy_writeoff") ?? 0).toBeGreaterThan(writtenOff);
      expect(feeRecord(w, c)).toMatchObject({ dueUsd: 5, bills: [[5, 28]], unpaid: 1, weeksPaid: 0, next: back + K.weekDays });
      c.usd.wallet = 100;
      expect(pay(w, c, {}, "usd")).toEqual({ ok: true });
      expect([c.usd.wallet, feeRecord(w, c)!.dueUsd, feeRecord(w, c)!.weeksPaid]).toEqual([95, 0, 1]);
    }

    // The week that ends as the wind-up starts: the fourth check in debt and the bill on one midnight.
    for (const weeks of [0, 1, 3]) {
      const x = world(applyLevers(EITHER, { "token.fees.dueFromCash": true }));
      const { c: d } = carrier(x, "Teasel", true);
      expect(pay(x, d, { file: true })).toEqual({ ok: true });
      for (let i = 0; i < 3; i++) van(x, d); // four trucks: $5.50 a week
      if (weeks > 0) expect(pay(x, d, { prepayWeeks: weeks })).toEqual({ ok: true });
      run(x, 1);
      owes(x, d, 900_000);
      run(x, 28);
      expect(d.liquidatingSince).toBe(28);
      const credit = feeRecord(x, d)!.credit;
      if (weeks === 0) expect(feeRecord(x, d)).toMatchObject({ dueUsd: 5.5, dueExtraUsd: 0.5, bills: [[5.5, 28]], unpaid: 1, weeksPaid: 0 });
      else expect(feeRecord(x, d)).toMatchObject({ dueUsd: 0, bills: [], unpaid: 0, weeksPaid: 1 });
      expect(credit).toBeCloseTo(5.5 * Math.max(0, weeks - 1), 6); // the credit pays it first
      for (let h = 0; h < 80 * 24 && d.liquidatingSince !== null; h++) stepHour(x);
      expect(d.liquidatingSince).toBe(null);
      expect([feeRecord(x, d)!.dueUsd, feeRecord(x, d)!.credit]).toEqual([weeks === 0 ? 5.5 : 0, credit]);
      if (weeks > 0) continue;
      // Trading again, the bill is taken from its cash at the first day's end that covers it.
      setCash(x, d, 5_000);
      run(x, Math.floor(x.t / DAY) + 1);
      expect(feeRecord(x, d)).toMatchObject({ dueUsd: 0, bills: [], unpaid: 0, weeksPaid: 1 });
    }

    // Its authority revoked on the week's last day with cash in hand: the bill falls due, and no cash is drawn for it.
    const y = world(CASH);
    const { c: e } = carrier(y, "Thrift", true);
    endDays(y, 0, 26);
    y.t = 27 * DAY + 600;
    revoke(y, e, "Unsatisfactory.", 90);
    const held = cash(y, e);
    expect(held).toBeGreaterThan(100_000);
    endDays(y, 27, 30);
    expect([cash(y, e), feeRecord(y, e)!.dueUsd, feeState(y, e)]).toEqual([held, 5, "stopped"]);
    expect(feeNextDraw(y, e)).toBe(null);
  });

  it("its fee state is true while it is wound up for its debts and after it: stopped, what it owes and the next bill's day; with nothing due, none", () => {
    for (const due of [true, false]) {
      const w = world(EITHER);
      const { c } = carrier(w, "Yarrow Two", true);
      const b = brokerage(w, c, "Yarrow Two Freight");
      if (!due) expect(pay(w, c, { prepayWeeks: 2 })).toEqual({ ok: true });
      run(w, 40);
      startLiquidation(w, c);
      const first = 40 + w.cfg.insolvency.restartAfterDays + K.weekDays; // its first bill's day, restarted as soon as it can be
      for (let day = 40; c.liquidatingSince !== null; day++) {
        if (day > 40) {
          expect(feeRecord(w, c)!.next).toBe(first);
          expect(feeCredit(w, c)!.runsOutDay).toBe(first + (due ? 0 : K.weekDays));
        }
        for (const x of [c, b]) {
          expect([feeState(w, x), feeCeased(w, x), feeNextDue(w, x)]).toEqual(due ? ["stopped", true, { day, usd: 5, overdue: true }] : ["none", false, null]);
          if (due) expect(feeOwed(w, x)).toMatchObject({ dueUsd: 5, dueDay: 28, dueWeeks: [{ usd: 5, dueDay: 28 }], unpaidInARow: 1, windUp: true, comebackUsd: null });
          else expect(feeOwed(w, x)).toBe(null);
        }
        expect([feeDueUsd(w, c), feePaidUp(w, c)]).toEqual([due ? 5 : 0, false]);
        if (due) expect(feeBillPay(w, c, "usd")).toMatchObject({ usd: 5, fromFd: 0, fromWalletUsd: 5, now: false, refusal: "not enough dollars" });
        expect(day).toBeLessThan(60);
        run(w, day + 1);
      }
      expect(feeRecord(w, c)!.next).toBe(first);
      expect([feeState(w, c), feeState(w, b), feeParked(w, c), feePaidUp(w, c)]).toEqual(due ? ["stopped", "stopped", true, false] : ["paidUp", "paidUp", false, true]);
      if (!due) continue;
      expect(feeOwed(w, c)).toMatchObject({ dueUsd: 5, windUp: false });
      c.usd.wallet = 5;
      expect(pay(w, c, {}, "usd")).toEqual({ ok: true });
      expect([feeState(w, c), feeState(w, b), c.usd.wallet]).toEqual(["paidUp", "paidUp", 0]);
    }
  });
});

describe("a company being wound up, not for unpaid fees: its owner pays its fees from the brokerage's FD and the wallet's dollars", () => {
  const EITHER = applyLevers(ON, { "token.fees.payIn": "either" });
  const AHEAD_NONE = "during its liquidation, a company's weeks ahead are paid in FD by its brokerage, and it has none";
  const run = (w: World, toDay: number) => {
    while (w.t < toDay * DAY) stepHour(w);
  };
  const sum = (w: World): number => {
    let a = 0;
    for (const [, x] of w.ledger.accounts()) a += x;
    return a;
  };
  const setCash = (w: World, x: Company, fd: number) => {
    w.ledger.post(w.t, companyAccount(x.id), "sink:test", cash(w, x) + 100_000, "test");
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(x.id), money(100_000 + fd), "test");
  };
  type Why = "debts" | "bar" | "good";
  const WHYS: Why[] = ["debts", "bar", "good"];
  const begin = (w: World, c: Company, why: Why) => (why === "debts" ? startLiquidation(w, c) : revoke(w, c, "Unsatisfactory.", why === "bar" ? 90 : PERMANENT_BAR));

  /**
   * Set-up: a carrier with its bill of day 28 unpaid (`credit`: weeks paid ahead instead, and nothing due) and its owner's
   * licensed brokerage with `fd` in cash (null: none), the carrier's cash at `held` and its wind-up begun at noon of day 40.
   */
  function woundUp(o: { cfg?: EconomyConfig; why?: Why; fd: number | null; wallet?: number; held?: number; credit?: number; launched?: boolean }) {
    const w = o.launched ? launchedWorld(o.cfg ?? ON) : world(o.cfg ?? ON);
    const { c } = carrier(w, "Catalpa", true);
    const b = o.fd === null ? null : brokerage(w, c, "Catalpa Freight", 100_000);
    if (b) expect(applyAction(w, b.id, { type: "stake_fd", fd: w.cfg.token.staking.roles.broker })).toEqual({ ok: true });
    if (o.credit) expect(pay(w, c, { prepayWeeks: o.credit })).toEqual({ ok: true });
    run(w, 40);
    w.t = 40 * DAY + 720;
    expect(feeDueUsd(w, c)).toBe(o.credit ? 0 : 5);
    setCash(w, c, o.held ?? -50_000);
    begin(w, c, o.why ?? "debts");
    if (b) setCash(w, b, o.fd!);
    c.usd.wallet = o.wallet ?? 0;
    expect([c.liquidatingSince, sum(w)]).toEqual([40, 0]);
    const seen: GameEvent[] = [];
    w.listener = (e) => void (e.kind === "feePaidInWindUp" && seen.push(e));
    /** What each account and the wallet hold: the carrier's cash and Reserve, the brokerage's cash, the wallet, burned, held by the studio. */
    const reads = () => ({ carrier: cash(w, c), reserve: reserveHeldFd(w, c.id), broker: b ? cash(w, b) : 0, wallet: c.usd.wallet, burned: w.ledger.balance("sink:buyback"), kept: w.ledger.balance(FEES_HELD) });
    return { w, c, b: b!, seen, reads };
  }

  /** The bill paid by the owner's order, `fromBrokerageFd` and `fromWalletUsd` named and taken to the cent, nothing from the carrier; the brokerage works again at once. */
  function paid(x: ReturnType<typeof woundUp>, fromBrokerageFd: number, fromWalletUsd: number, inn: "fd" | "usd" = "fd"): void {
    const { w, c, b, seen, reads } = x;
    const was = reads();
    const p = feeBillPay(w, c, inn)!;
    expect(p).toEqual({ usd: 5, fd: feeFdFor(w, 5), fromFd: 0, fromBrokerageFd, fromWalletUsd, now: true, refusal: null });
    if (b) expect([feeCeased(w, b), feeState(w, b), feeBillPay(w, b, inn)]).toEqual([true, "stopped", p]);
    expect(pay(w, c, {}, inn)).toEqual({ ok: true });
    const now = reads();
    expect([now.carrier, now.reserve]).toEqual([was.carrier, was.reserve]);
    expect([money(was.broker - now.broker), money(was.wallet - now.wallet)]).toEqual([fromBrokerageFd, fromWalletUsd]);
    const burn = money(fromBrokerageFd * K.burnShare);
    expect([money(now.burned - was.burned), money(now.kept - was.kept)]).toEqual([burn, money(fromBrokerageFd - burn)]);
    expect(seen).toEqual([{ kind: "feePaidInWindUp", companyId: c.id, brokerageId: fromBrokerageFd > 0 ? b.id : null, ahead: false, weeks: 1, usd: 5, fromBrokerageFd, fromWalletUsd, priceUsd: feePriceUsd(w) }]);
    expect(feeRecord(w, c)).toMatchObject({ dueUsd: 0, bills: [], unpaid: 0, weeksPaid: 1, closed: false });
    expect([feeBillPay(w, c, inn), feeState(w, c), feeCeased(w, c), sum(w)]).toEqual([null, "none", false, 0]);
    if (b) expect([feeCeased(w, b), capitalHeld(w, b)]).toEqual([false, null]);
  }

  /** The bill and weeks ahead refused in the words named, nothing taken. */
  function refused(x: ReturnType<typeof woundUp>, reason: string, inn: "fd" | "usd" = "fd"): void {
    const { w, c, seen, reads } = x;
    const was = reads();
    expect(feeBillPay(w, c, inn)).toMatchObject({ usd: 5, fromFd: 0, now: false, refusal: reason });
    expect(pay(w, c, {}, inn)).toEqual({ ok: false, reason });
    expect([reads(), feeDueUsd(w, c), feeCeased(w, c), seen, sum(w)]).toEqual([was, 5, true, [], 0]);
  }

  it("the brokerage's FD pays the bill at the day's price, half burned and half held, and nothing of the carrier's; its stop ends that day, and the carrier restarts with nothing due", () => {
    for (const why of WHYS)
      for (const held of [-50_000, 3_000]) {
        const x = woundUp({ why, fd: 20_000, wallet: 50, held });
        paid(x, 500, 0);
        const back = why === "debts" ? 40 + x.w.cfg.insolvency.restartAfterDays : 130;
        if (why === "good") continue;
        run(x.w, back + 1);
        expect([x.c.liquidatingSince, feeDueUsd(x.w, x.c), feeState(x.w, x.c), feeCeased(x.w, x.c), feeRecord(x.w, x.c)!.next, sum(x.w)]).toEqual([null, 0, "paidUp", false, back + K.weekDays, 0]);
      }
    // After the launch, at the pool's price.
    const y = woundUp({ launched: true, fd: 300_000, wallet: 50 });
    const fd = feeFdFor(y.w, 5);
    expect(fd).not.toBe(500);
    paid(y, fd, 0);
  });

  it("the brokerage short of the bill: all it holds and the rest from the wallet's dollars; neither enough: refused as named, nothing taken", () => {
    for (const why of WHYS) {
      paid(woundUp({ why, fd: 120, wallet: 3.8 }), 120, 3.8);
      paid(woundUp({ why, fd: 0, wallet: 5 }), 0, 5);
      paid(woundUp({ why, fd: -40, wallet: 5 }), 0, 5); // below 0 it pays none
      refused(woundUp({ why, fd: 120, wallet: 3.79, held: 3_000 }), "not enough FD in its brokerage or dollars");
    }
    // Paid in dollars: all of it from the wallet, whatever the brokerage holds.
    paid(woundUp({ cfg: EITHER, fd: 20_000, wallet: 5 }), 0, 5, "usd");
    refused(woundUp({ cfg: EITHER, fd: 20_000, wallet: 4.99 }), "not enough dollars", "usd");
    refused(woundUp({ fd: 20_000, wallet: 50 }), "fees are paid in FD", "usd");
  });

  it("a brokerage that may not send its carrier money pays none of it: the wallet pays all, or the order is refused in its words", () => {
    const holds: [(w: World, b: Company) => void, string][] = [
      [(_w, b) => (b.weeksInDebt = 1), "it was past the debt limit at its last weekly check"],
      [(_w, b) => (b.tierGraceDay = 60), "it is below its minimum stake"],
      [(w, b) => startLiquidation(w, b), "it is being liquidated"],
    ];
    for (const [hold, why] of holds) {
      const set = (wallet: number) => {
        const x = woundUp({ fd: 20_000, wallet });
        hold(x.w, x.b);
        setCash(x.w, x.b, 20_000);
        expect(feeWindUpFunds(x.w, x.c)).toMatchObject({ brokerageId: x.b.id, fd: 0, held: capitalHeld(x.w, x.b) });
        return x;
      };
      refused(set(4.99), `not enough dollars, and its brokerage can't pay now: ${why}`);
      const x = set(5);
      expect(feeBillPay(x.w, x.c)).toEqual({ usd: 5, fd: 500, fromFd: 0, fromBrokerageFd: 0, fromWalletUsd: 5, now: true, refusal: null });
      expect(pay(x.w, x.c)).toEqual({ ok: true });
      expect([cash(x.w, x.b), x.c.usd.wallet, feeDueUsd(x.w, x.c)]).toEqual([20_000, 0, 0]);
      // Weeks ahead in FD take no dollars.
      expect(pay(x.w, x.c, { prepayWeeks: 1 })).toEqual({ ok: false, reason: `its brokerage can't pay now: ${why}` });
    }
  });

  it("with no brokerage the wallet pays it, and the restarted company isn't stopped for that bill", () => {
    refused(woundUp({ fd: null, wallet: 4.99, held: 3_000 }), "not enough dollars");
    for (const why of ["debts", "bar"] as const) {
      const x = woundUp({ why, fd: null, wallet: 5, held: 3_000 });
      paid(x, 0, 5);
      const back = 40 + (why === "debts" ? x.w.cfg.insolvency.restartAfterDays : 90);
      run(x.w, back + 1);
      expect([x.c.liquidatingSince, feeCeased(x.w, x.c), feeState(x.w, x.c)]).toEqual([null, false, "paidUp"]);
    }
  });

  it("barred for good, its brokerage pays the bill and works on, no week falling due; it is sold no weeks ahead, and there is no room for any", () => {
    const x = woundUp({ cfg: EITHER, why: "good", fd: 20_000, wallet: 100 });
    paid(x, 500, 0);
    const was = x.reads();
    for (const c of [x.c, x.b]) expect([feePrepayRoom(x.w, c), feeCreditCover(x.w, c)]).toEqual([null, null]);
    for (const inn of ["fd", "usd"] as const)
      for (const prepayWeeks of [1, 4]) expect(pay(x.w, x.c, { prepayWeeks }, inn)).toEqual({ ok: false, reason: "no bill falls due for a company barred for good: there are no weeks to pay ahead" });
    expect(x.reads()).toEqual(was);
    for (let day = 41; day <= 40 + 3 * K.weekDays; day++) {
      run(x.w, day);
      expect([day, x.c.liquidatingSince, feeDueUsd(x.w, x.c), feeCeased(x.w, x.b), feeCredit(x.w, x.c)!.usd]).toEqual([day, 40, 0, false, 0]);
    }
  });

  it("weeks ahead are paid whole from the brokerage's FD or whole in dollars, once nothing is due; the credit covers the bills after the restart", () => {
    const x = woundUp({ cfg: EITHER, fd: 20_000, wallet: 50, held: 3_000 });
    expect(pay(x.w, x.c, { prepayWeeks: 2 })).toEqual({ ok: false, reason: "pay what's due before you pay ahead" });
    expect(pay(x.w, x.c)).toEqual({ ok: true });
    expect(feePrepayRoom(x.w, x.c)!.weeks).toBe(K.prepay.maxWeeks);
    x.seen.length = 0;
    const was = x.reads();
    const usd = (n: number) => money(5 * n * (1 - (n >= K.prepay.discountFromWeeks ? K.prepay.discountPct / 100 : 0)));
    expect(pay(x.w, x.c, { prepayWeeks: 2 })).toEqual({ ok: true });
    expect([x.reads().carrier, money(was.broker - x.reads().broker), x.reads().wallet]).toEqual([3_000, usd(2) * 100, was.wallet]);
    expect(x.seen).toEqual([{ kind: "feePaidInWindUp", companyId: x.c.id, brokerageId: x.b.id, ahead: true, weeks: 2, usd: usd(2), fromBrokerageFd: usd(2) * 100, fromWalletUsd: 0, priceUsd: 0.01 }]);
    const b = cash(x.w, x.b);
    expect(pay(x.w, x.c, { prepayWeeks: 1 }, "usd")).toEqual({ ok: true });
    expect([cash(x.w, x.b), cash(x.w, x.c), money(was.wallet - x.c.usd.wallet), feeCredit(x.w, x.c)!.usd, sum(x.w)]).toEqual([b, 3_000, usd(1), 15, 0]);
    setCash(x.w, x.b, 100);
    expect(pay(x.w, x.c, { prepayWeeks: 1 })).toEqual({ ok: false, reason: "not enough FD in its brokerage" }); // in FD, whole or not at all
    expect([cash(x.w, x.b), feeCredit(x.w, x.c)!.usd]).toEqual([100, 15]);
    // The first two bills after the restart come off the credit.
    const back = 40 + x.w.cfg.insolvency.restartAfterDays;
    run(x.w, back + 2 * K.weekDays + 1);
    expect(feeRecord(x.w, x.c)).toMatchObject({ dueUsd: 0, credit: 5, weeksPaid: 3, unpaid: 0 });
    // With no brokerage, in dollars only.
    const y = woundUp({ cfg: EITHER, fd: null, wallet: 50, held: 3_000, credit: 2 });
    expect(pay(y.w, y.c, { prepayWeeks: 1 })).toEqual({ ok: false, reason: AHEAD_NONE });
    expect(pay(y.w, y.c, { prepayWeeks: 1 }, "usd")).toEqual({ ok: true });
    expect([cash(y.w, y.c), feeCredit(y.w, y.c)!.usd]).toEqual([3_000, 10]);
  });

  it("a filing, and an order that buys Pro too, wait for the restart; a bill in the same wind-up is still paid", () => {
    const x = woundUp({ cfg: applyLevers(ON, { "token.pro.enabled": true }), fd: 20_000, wallet: 50, held: 9_000 });
    const was = x.reads();
    const wait = { ok: false, reason: "the company is being liquidated: filing its authority or buying Pro has to wait for its restart" };
    expect(pay(x.w, x.c, { file: true })).toEqual(wait);
    for (const extra of [{}, { file: true }, { prepayWeeks: 1 }]) expect(applyAction(x.w, x.c.id, { type: "pay_fee", in: "fd", pro: true, ...extra })).toEqual(wait);
    expect([x.reads(), feeDueUsd(x.w, x.c), x.seen]).toEqual([was, 5, []]);
    paid(x, 500, 0);
  });

  it("Pro alone, with nothing due, is refused in a wind-up as with a fee, and a filing in the same words: it waits for the restart, or there is none; the carrier's cash and Pro's weeks stay", () => {
    const waits = "the company is being liquidated: filing its authority or buying Pro has to wait for its restart";
    const never = "the company is barred for good: it can't file its authority or buy Pro";
    for (const [why, reason] of [["debts", waits], ["bar", waits], ["good", never]] as const) {
      const { w, c, reads } = woundUp({ cfg: applyLevers(ON, { "token.pro.enabled": true }), why, fd: 20_000, wallet: 50, held: 9_000, credit: 1 });
      const pro = { paidThrough: 56 * DAY, kind: "paid" as const, asleep: [] };
      c.pro = { ...pro }; // set-up: Pro paid to day 56
      expect(feeDueUsd(w, c)).toBe(0);
      for (const day of [40, 41, 45]) {
        run(w, day);
        setCash(w, c, 9_000);
        const was = reads();
        for (const extra of [{}, { file: true }, { prepayWeeks: 1 }]) expect([day, applyAction(w, c.id, { type: "pay_fee", in: "fd", pro: true, ...extra })]).toEqual([day, { ok: false, reason }]);
        expect(pay(w, c, { file: true })).toEqual({ ok: false, reason });
        expect([was.carrier, reads(), c.pro]).toEqual([9_000, was, pro]);
      }
      if (why !== "debts") continue;
      run(w, 40 + w.cfg.insolvency.restartAfterDays + 1);
      expect(c.liquidatingSince).toBe(null);
      setCash(w, c, 9_000);
      expect(applyAction(w, c.id, { type: "pay_fee", in: "fd", pro: true })).toEqual({ ok: true }); // restarted, it buys Pro again
    }
    // With the fees off, Pro alone is refused the same.
    const w = world(applyLevers(OFF, { "token.pro.enabled": true }));
    const { c } = carrier(w, "Rowan");
    startLiquidation(w, c);
    setCash(w, c, 9_000);
    expect(applyAction(w, c.id, { type: "pay_fee", in: "fd", pro: true })).toEqual({ ok: false, reason: waits });
    expect([cash(w, c), c.pro]).toEqual([9_000, undefined]);
  });

  it("no day's end takes a fee from the brokerage, and outside such a wind-up no order does", () => {
    // In the wind-up, with the bills taken from the cash at the day's end (dueFromCash).
    const y = world(CASH);
    const { c } = carrier(y, "Medlar", true);
    const b = brokerage(y, c, "Medlar Freight", 100_000);
    expect(applyAction(y, b.id, { type: "stake_fd", fd: y.cfg.token.staking.roles.broker })).toEqual({ ok: true });
    run(y, 27);
    setCash(y, c, -100);
    setCash(y, b, 20_000);
    run(y, 28); // its cash can't cover the bill
    expect([feeDueUsd(y, c), feeCeased(y, b), feeWindUpFunds(y, c)]).toEqual([5, true, null]);
    startLiquidation(y, c);
    const taken: string[] = [];
    const post = y.ledger.post.bind(y.ledger);
    y.ledger.post = (t, from, to, fd, ref, mode) => {
      if (ref.startsWith("fee:")) taken.push(`${from}>${to}`);
      return post(t, from, to, fd, ref, mode);
    };
    run(y, 35);
    expect([taken, feeDueUsd(y, c), feeCeased(y, b), c.liquidatingSince]).toEqual([[], 5, true, 28]);
    expect(pay(y, c)).toEqual({ ok: true });
    expect(taken).toEqual([`${companyAccount(b.id)}>sink:buyback`, `${companyAccount(b.id)}>${FEES_HELD}`]);

    // Trading, stopped: its own FD, then the wallet's dollars; closed for fees: the same for the comeback. Weeks ahead and a filing: its own.
    const z = world(ON);
    const { c: d } = carrier(z, "Quince", true);
    const e = brokerage(z, d, "Quince Freight", 20_000);
    e.tierGraceDay = null;
    endDays(z, 0, 27);
    z.t = 28 * DAY + 60;
    setCash(z, d, 120);
    setCash(z, e, 20_000);
    d.usd.wallet = 3.79;
    expect(capitalHeld(z, e)).toBe(null);
    expect(feeBillPay(z, d)).toEqual({ usd: 5, fd: 500, fromFd: 120, fromBrokerageFd: 0, fromWalletUsd: 3.8, now: false, refusal: "not enough FD or dollars" });
    expect(pay(z, d)).toEqual({ ok: false, reason: "not enough FD or dollars" });
    d.usd.wallet = 3.8;
    expect(pay(z, d)).toEqual({ ok: true });
    expect([cash(z, d), d.usd.wallet, cash(z, e)]).toEqual([0, 0, 20_000]);
    for (const extra of [{ prepayWeeks: 1 }, { file: true }]) expect(pay(z, d, extra)).toEqual({ ok: false, reason: "not enough FD" });
    expect(cash(z, e)).toBe(20_000);
    const shut = liquidated(ON);
    expect([feeWindUpFunds(shut.w, shut.c), feeComebackPay(shut.w, shut.c)!.fromBrokerageFd]).toEqual([null, 0]);
  });

  it("the fee takes none of the FD a call-back is owed: what the carrier moved to its brokerage and still owes stays there, and the restart's call takes it", () => {
    const CALL = applyLevers(ON, { "insolvency.capitalCallBack.enabled": true });
    const set = (o: { owes: number; brokerFd: number; wallet: number; why?: Why; cfg?: EconomyConfig }) => {
      const w = world(o.cfg ?? CALL);
      const { c } = carrier(w, "Persimmon", true);
      const b = brokerage(w, c, "Persimmon Freight", 100_000);
      expect(applyAction(w, b.id, { type: "stake_fd", fd: w.cfg.token.staking.roles.broker })).toEqual({ ok: true });
      run(w, 20);
      expect(applyAction(w, c.id, { type: "transfer_capital", fd: 10_000 })).toEqual({ ok: true });
      run(w, 40);
      setCash(w, c, -o.owes);
      begin(w, c, o.why ?? "debts");
      setCash(w, c, -o.owes); // whatever the wind-up's start brought in or took
      setCash(w, b, o.brokerFd);
      c.usd.wallet = o.wallet;
      return { w, c, b };
    };
    // It moved 10,000 and owes 60,000: all 10,000 may be called back, so the brokerage pays from what it holds over that.
    for (const [brokerFd, owes, fromBrokerageFd, fromWalletUsd] of [[10_500, 60_000, 500, 0], [10_120, 60_000, 120, 3.8], [10_000, 60_000, 0, 5], [9_000, 60_000, 0, 5], [4_120, 4_000, 120, 3.8]] as const) {
      const { w, c, b } = set({ owes, brokerFd, wallet: 5 });
      const callFd = Math.min(10_000, owes);
      expect(feeWindUpFunds(w, c)).toEqual({ brokerageId: b.id, fd: Math.max(0, brokerFd - callFd), callBackFd: callFd, held: null });
      expect(feeBillPay(w, c)).toMatchObject({ fromFd: 0, fromBrokerageFd, fromWalletUsd, now: true });
      expect(pay(w, c)).toEqual({ ok: true });
      expect([money(brokerFd - cash(w, b)), money(5 - c.usd.wallet), cash(w, c)]).toEqual([fromBrokerageFd, fromWalletUsd, -owes]);
      const called: number[] = [];
      w.listener = (e) => void (e.kind === "capitalCalledBack" && e.companyId === c.id && called.push(e.calledFd));
      run(w, 40 + w.cfg.insolvency.restartAfterDays + 1);
      expect([c.liquidatingSince, called.length, sum(w)]).toEqual([null, 1, 0]);
      if (owes === 60_000) expect(called).toEqual([10_000]); // the whole of it, the fee paid or not
    }
    const short = set({ owes: 60_000, brokerFd: 10_120, wallet: 3.79 });
    expect(feeBillPay(short.w, short.c)).toMatchObject({ now: false, refusal: "not enough FD in its brokerage over the capital to be called back or dollars" });
    expect(pay(short.w, short.c)).toEqual({ ok: false, reason: "not enough FD in its brokerage over the capital to be called back or dollars" });
    // Barred for good it doesn't restart, and with the rule off nothing is called: the whole of the brokerage's cash may pay.
    for (const o of [{ why: "good" as const }, { cfg: applyLevers(ON, { "insolvency.capitalCallBack.enabled": false }) }]) {
      const { w, c, b } = set({ owes: 60_000, brokerFd: 600, wallet: 0, ...o });
      expect(feeWindUpFunds(w, c)).toEqual({ brokerageId: b.id, fd: 600, callBackFd: 0, held: null });
      expect(pay(w, c)).toEqual({ ok: true });
      expect(cash(w, b)).toBe(100);
    }
  });

  it("restored from a checkpoint before the payment or after it, the world runs on the same, the ledger at zero", () => {
    for (const before of [true, false]) {
      const { w, c } = woundUp({ fd: 120, wallet: 50 });
      if (!before) expect(pay(w, c)).toEqual({ ok: true });
      const x = decodeWorld(encodeWorld(w), { cfg: ON, net: w.net, feeds: w.feeds }).w;
      const d = x.companies.find((k) => k.id === c.id)!;
      if (before) for (const [v, k] of [[w, c], [x, d]] as const) expect(pay(v, k)).toEqual({ ok: true });
      for (const v of [w, x]) run(v, 40 + w.cfg.insolvency.restartAfterDays + 2);
      expect([sum(w), sum(x), feeDueUsd(w, c), d.liquidatingSince]).toEqual([0, 0, 0, null]);
      expect(encodeWorld(x)).toEqual(encodeWorld(w));
    }
  });
});

describe("what a closure would forfeit (feeClosureForfeit)", () => {
  /** A carrier with an airdrop paid spend-only and its brokerage, with FD in every place a closure takes it from, and paper owed by both. */
  function stocked() {
    const w = world(applyLevers(ON, { "token.fees.payIn": "either", "token.payment.enabled": true, "token.payment.factoring.contract.enabled": false }));
    const { c, truck } = carrier(w, "Sumac");
    c.milesTotal = 1_000;
    const seed = formCompany(w, { name: "Seed", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false });
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(seed.id), 200_000, "test");
    seed.milesTotal = 1_000;
    seed.usd.wallet = 1_000;
    expect(applyAction(w, seed.id, { type: "bid_auction", usd: 1_000 })).toEqual({ ok: true });
    launchToken(w);
    c.usd.wallet = 100;
    const b = brokerage(w, c, "Sumac Freight", 40_000);
    const { c: other } = carrier(w, "Teak");
    const give = (x: Company, fd: number) => w.ledger.post(w.t, "faucet:starting_grant", companyAccount(x.id), fd, "test");
    give(c, 5_000_000);
    give(other, 5_000_000);
    for (const a of [
      { type: "pay_fee", in: "usd", file: true },
      { type: "reserve_deposit", fd: 11_000 },
      { type: "reserve_withdraw", fd: 1_000 },
      { type: "stake_fd", fd: 12_000 },
      { type: "unstake_fd", fd: 2_000, instant: false },
      { type: "deposit_finance", amountFd: 13_000 },
      { type: "deposit_pool", line: "insurance", amountFd: 14_000 },
      { type: "withdraw_pool", line: "insurance", amountFd: 4_000 },
      { type: "sell_fd", fd: 1_500 },
      { type: "buy_item", item: "yardSmall", pay: "fd" },
    ] as Action[])
      expect([a.type, applyAction(w, c.id, a)]).toEqual([a.type, { ok: true }]);
    bill(w, { payer: 0, faucet: "faucet:npc_shipper", payee: c, amountFd: 3_000, ref: "test" });
    bill(w, { payer: c.id, payee: other, amountFd: 2_500, ref: "test" });
    bill(w, { payer: b.id, payee: other, amountFd: 1_700, ref: "test" });
    c.fuelGalMonth = 1_000;
    return { w, c, b, truck, other };
  }
  const taken = (w: World) => w.ledger.balance("sink:buyback") + w.ledger.balance(HAUL_POT);

  it("names each source, what is kept for the paper owed and that paper's total, and the closure then takes exactly that", () => {
    for (const sold of [false, true]) {
      const { w, c, b, truck, other } = stocked();
      const f = feeClosureForfeit(w, c)!;
      expect(feeClosureForfeit(w, b)).toEqual(f); // a brokerage reads its carrier's
      const had = cash(w, c);
      expect(f.carrier).toMatchObject({
        companyId: c.id, cashFd: money(had), reserveFd: 11_000, stakeFd: 12_000, financeFd: 13_000, bondsFd: w.cfg.token.catalogue.items.yardSmall.bondFd,
        leaseDepositFd: 0, stockFd: 0, invoicesFd: 3_000, cashOutsFd: 1_500, poolExitsFd: 4_000, judgmentsFd: 0, fuelTaxFd: money(1_000 * w.cfg.costs.fuelTax.perGal),
        paperFd: 2_500, keptFd: 2_500, businesses: 0, facilities: 0,
      });
      expect(f.brokerage).toMatchObject({ companyId: b.id, cashFd: money(cash(w, b)), paperFd: 1_700, keptFd: 1_700, fleet: { trucks: 0, trailers: 0, onOrder: 0, firstPriceFd: 0, scrapFd: 0 } });
      expect([f.paperFd, f.keptFd]).toEqual([4_200, 4_200]);
      expect(f.forfeitFd).toBeCloseTo(f.holdsFd - 4_200, 2);
      expect(f.burnFd).toBeCloseTo(f.forfeitFd / 2, 1);
      expect(f.burnFd + f.potFd).toBeCloseTo(f.forfeitFd, 2);
      const value = truckValue(w, truck);
      const k = w.cfg;
      expect(f.carrier.fleet).toMatchObject({ trucks: 1, trailers: 1, onOrder: 0 });
      expect(f.carrier.fleet.firstPriceFd).toBeCloseTo(value * k.insolvency.fireSaleStartPctOfValue * (1 - k.usedMarket.feePct) * (1 - settlementShare(k)), 1);
      expect(f.withFleetFd.firstPriceFd).toBeCloseTo(f.forfeitFd + f.carrier.fleet.firstPriceFd, 1);
      expect(f.withFleetFd.scrapFd).toBeCloseTo(f.forfeitFd + f.carrier.fleet.scrapFd, 1);
      expect(f.airdropFd + f.carrier.airdropBurnFd).toBeGreaterThan(1_000);

      const before = taken(w);
      const forfeited = w.token.airdrop.forfeitedFd;
      expect(feeCloseNow(w, c)).toBe(null);
      expect(w.token.airdrop.forfeitedFd - forfeited).toBeCloseTo(f.airdropFd + f.carrier.airdropBurnFd + f.brokerage!.airdropBurnFd, 2);
      expect(feeClosureForfeit(w, c)).toBe(null); // closed: nothing left to warn of
      processLiquidations(w);
      const lot = w.listings.find((l) => l.status === "open" && l.sellerId === c.id)!;
      if (sold) expect(applyAction(w, other.id, { type: "buy_listing", listingId: lot.id })).toEqual({ ok: true });
      for (let day = 1; day <= 40; day++) { // its rig unsold is scrapped in the fifth week; its pool withdrawal comes in after four
        w.t = day * DAY + 120;
        dailyPools(w);
        dailyReserve(w);
        dailyStaking(w);
        processLiquidations(w);
        if (day % 7 === 0) stepListings(w);
        endDay(w, day);
      }
      expect(feeRecord(w, c)!.shut).toBe(true);
      expect([money(cash(w, c)), money(cash(w, b))]).toEqual([f.carrier.keptFd, f.brokerage!.keptFd]);
      expect(taken(w) - before).toBeCloseTo(sold ? f.withFleetFd.firstPriceFd : f.withFleetFd.scrapFd, 0);
    }
  });

  it("a judgment it owes is paid before the forfeit: in the sum it takes its amount off, and the closure takes that much less", () => {
    const { w, c } = stocked();
    const without = feeClosureForfeit(w, c)!;
    c.judgmentFd = 5_000; // set-up: a judgment standing
    const f = feeClosureForfeit(w, c)!;
    expect([without.carrier.judgmentsFd, f.carrier.judgmentsFd]).toEqual([0, 5_000]);
    for (const read of [(x: typeof f) => x.carrier.holdsFd, (x: typeof f) => x.holdsFd, (x: typeof f) => x.forfeitFd, (x: typeof f) => x.withFleetFd.firstPriceFd, (x: typeof f) => x.withFleetFd.scrapFd]) expect(read(without) - read(f)).toBeCloseTo(5_000, 2);
    const before = taken(w);
    expect(feeCloseNow(w, c)).toBe(null);
    for (let day = 1; day <= 40; day++) {
      w.t = day * DAY + 120;
      dailyPools(w);
      dailyReserve(w);
      dailyStaking(w);
      processLiquidations(w);
      dailySafety(w); // what is owed on judgments is taken from what came in
      if (day % 7 === 0) stepListings(w);
      endDay(w, day);
    }
    expect([feeRecord(w, c)!.shut, c.judgmentFd]).toEqual([true, 0]);
    expect(taken(w) - before).toBeCloseTo(f.withFleetFd.scrapFd, 0);
  });

  it("counts the rigs on order, one bought on a loan, at what they bring as scrap less what the loan leaves owing", () => {
    const { w, c } = stocked();
    for (const finance of [false, true]) expect(applyAction(w, c.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false, finance })).toEqual({ ok: true });
    const loan = w.purchaseLoans.find((l) => l.borrowerId === c.id)!;
    const f = feeClosureForfeit(w, c)!;
    const rig = w.cfg.assets.tractor.scrapShare * w.cfg.dealerFd.tractor.workhorse + w.cfg.assets.trailer.scrapShare * w.cfg.dealerFd.trailer.van;
    expect(f.carrier.fleet).toMatchObject({ trucks: 1, trailers: 1, onOrder: 2 });
    expect(f.carrier.fleet.scrapFd).toBeCloseTo(3 * rig - loan.principalFd + w.ledger.balance(loanStakeAccount(loan.id)), 1);
    const before = taken(w);
    expect(feeCloseNow(w, c)).toBe(null);
    for (let day = 1; day <= 100 && !(feeRecord(w, c)!.shut && day > 30); day++) {
      w.t = day * DAY + 120;
      dailyPools(w);
      dailyReserve(w);
      deliverOrders(w);
      processLiquidations(w);
      if (day % 7 === 0) stepListings(w);
      endDay(w, day);
    }
    expect([feeRecord(w, c)!.shut, loan.principalFd]).toEqual([true, 0]);
    expect(taken(w) - before).toBeCloseTo(f.withFleetFd.scrapFd, 0);
  });

  it("with more paper than it holds all of it is kept and nothing is forfeited; null for a company being wound up for its debts and with the fees off", () => {
    const w = world(ON);
    const { c } = carrier(w, "Upas", true);
    const { c: other } = carrier(w, "Vetch");
    bill(w, { payer: c.id, payee: other, amountFd: 1_000_000, ref: "test" });
    const f = feeClosureForfeit(w, c)!;
    expect(f).toMatchObject({ holdsFd: money(cash(w, c)), paperFd: 1_000_000, keptFd: money(cash(w, c)), forfeitFd: 0, burnFd: 0, potFd: 0, brokerage: null });
    startLiquidation(w, c);
    expect(feeClosureForfeit(w, c)).toBe(null);
    const off = world(OFF);
    expect(feeClosureForfeit(off, carrier(off, "Wych").c)).toBe(null);
  });
});

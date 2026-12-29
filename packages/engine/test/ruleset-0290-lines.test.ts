import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, COMMODITIES, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  applyAction,
  autoBook,
  companyAccount,
  createWorld,
  formCompany,
  hookedTrailer,
  stepHour,
  truckValue,
  weeklyPurchaseLoans,
  type Company,
  type Contract,
  type GameEvent,
  type Load,
  type PurchaseLoan,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { seatDriver } from "../src/world.js";

/**
 * The next ruleset's engine, part 7, for a person's company. contracts.acceptAfterBooking (actions.ts accept_tender,
 * board.ts autoBook and bookLoad): a tender is accepted when its booking is made; a booking refused leaves it open, nothing
 * recorded. safety.maintenance.deferredAnyDay (safety.ts dailySafety, weeklySafety): a day closed on deferred maintenance
 * puts the week's skipped maintenance on the records at the weekly check. equipmentFinance.purchase.seizeAtDelivery
 * (trips.ts deliver, purchaseLoans.ts seize): a defaulted loan's truck is taken when it delivers, the delivery paid first; a
 * load booked ahead for it goes back on the board with no claim. A bot's tenders, records and loans are unchanged.
 */
const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);

// The live levers (all three switches on), no breakdowns, the unlock ladder off.
const ON: EconomyConfig = {
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
};
const TENDER_OFF = applyLevers(ON, { "contracts.acceptAfterBooking": false });
const DEFER_OFF = applyLevers(ON, { "safety.maintenance.deferredAnyDay": false });
const SEIZE_OFF = applyLevers(ON, { "equipmentFinance.purchase.seizeAtDelivery": false });

const DAL = net.hubs.findIndex((h) => h.id === "DAL");
const lane = net.lanes.find((l) => l.origin === DAL && l.miles > 300 && l.miles < 600)!;
const back = net.lanes.find((l) => l.origin === lane.dest && l.dest === DAL) ?? net.lanes.find((l) => l.origin === lane.dest)!;
const DRY = COMMODITIES.findIndex((c) => c.equipment === "van" && c.spoilHours === null);
const DAY = economyConfig.time.gameMinutesPerDay;

const world = (cfg: EconomyConfig, seed = 7): World => createWorld({ cfg, net, feeds: neutralFeeds, seed });

/** A carrier at Dallas with an idle crewed van, a person's unless `human` is false. */
function carrier(w: World, name: string, human = true, orders: StandingOrder[] = []): { c: Company; truck: Truck } {
  const c = formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders, freePath: false, human });
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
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

/** An active contract on the Dallas lane for `c` at 3.00/mi, and a load tendered to it under that contract for 12 hours. */
function tender(w: World, c: Company): { k: Contract; l: Load } {
  const k: Contract = {
    id: w.nextContractId++, carrierId: c.id, origin: lane.origin, dest: lane.dest, laneId: lane.id, equipment: "van",
    originPlace: PLACE_OF_HUB[lane.origin]!, destPlace: PLACE_OF_HUB[lane.dest]!, ratePerMile: 3.0, loadsPerWeek: 2,
    startDay: 0, endDay: 91, offerExpiresDay: 0, tendered: 0, accepted: 0, acceptance: 1, cut: false, status: "active", stakeFd: 0,
  };
  w.contracts.push(k);
  const l = load(w, { contractId: k.id, tenderedTo: c.id, tenderUntil: w.t + 12 * 60 });
  return { k, l };
}

/** Every posting from now on whose ref starts with `prefix`, summed. */
function postedTo(w: World, prefix: string): () => number {
  let fd = 0;
  const post = w.ledger.post.bind(w.ledger);
  w.ledger.post = (t, from, to, x, r, mode) => {
    if (r.startsWith(prefix)) fd += x;
    return post(t, from, to, x, r, mode);
  };
  return () => Math.round(fd * 100) / 100;
}

function events(w: World): GameEvent[] {
  const out: GameEvent[] = [];
  w.listener = (e) => out.push(e);
  return out;
}

const accept = (w: World, c: Company, truck: Truck, l: Load) => applyAction(w, c.id, { type: "accept_tender", truckId: truck.id, loadId: l.id });
const book = (w: World, c: Company, truck: Truck, l: Load) => applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: l.id });
const CONTRACTS: StandingOrder = { kind: "contracts", acceptOffers: false, spotAbovePct: null, maxDeadheadMi: 150 };
const ANYWHERE: StandingOrder = { kind: "region", radiusMi: null };

describe("the switches", () => {
  it("are off in the base config and on in the live levers", () => {
    expect(economyConfig.contracts.acceptAfterBooking).toBe(false);
    expect(economyConfig.safety.maintenance.deferredAnyDay).toBe(false);
    expect(economyConfig.equipmentFinance.purchase.seizeAtDelivery).toBe(false);
    expect(LIVE.contracts.acceptAfterBooking).toBe(true);
    expect(LIVE.safety.maintenance.deferredAnyDay).toBe(true);
    expect(LIVE.equipmentFinance.purchase.seizeAtDelivery).toBe(true);
  });
});

describe("contracts.acceptAfterBooking: a tender is accepted when its booking is made", () => {
  it("an accepted tender whose booking is refused gives the booking's reason, is not recorded and stays open as it was", () => {
    const w = world(ON);
    const { c, truck } = carrier(w, "Person");
    const { k, l } = tender(w, c);
    const until = l.tenderUntil;
    const acceptance = c.tenderAcceptance;
    c.authority.status = "suspended"; // the booking's own check (board.ts bookLoad)
    expect(accept(w, c, truck, l)).toEqual({ ok: false, reason: "your authority isn't active" });
    expect([k.tendered, k.accepted, k.acceptance, c.tenderAcceptance]).toEqual([0, 0, 1, acceptance]);
    expect([l.status, l.tenderedTo, l.tenderUntil, l.carrierId]).toEqual(["open", c.id, until, null]);
    expect(truck.status).toBe("idle");
  });

  it("a tender check that fails refuses before the booking, in its own words, the tender left open", () => {
    const w = world(ON);
    const { c, truck } = carrier(w, "Person");
    const { k, l } = tender(w, c);
    truck.trailer = "reefer";
    expect(accept(w, c, truck, l)).toEqual({ ok: false, reason: "wrong trailer" });
    expect([k.tendered, l.tenderedTo]).toEqual([0, c.id]);
  });

  it("an accepted tender whose booking is made is recorded once and closed", () => {
    const w = world(ON);
    const { c, truck } = carrier(w, "Person");
    const { k, l } = tender(w, c);
    expect(accept(w, c, truck, l)).toEqual({ ok: true });
    expect([k.tendered, k.accepted]).toEqual([1, 1]);
    expect(l.status).not.toBe("open");
    expect([l.tenderedTo, l.tenderUntil, l.carrierId, l.truckId, l.clearedRate]).toEqual([0, 0, c.id, truck.id, 3.0]);
  });

  it("the dispatcher's tenders: a booking refused leaves the tender open and unrecorded; once it can book, it books and records", () => {
    const w = world(ON);
    const { c, truck } = carrier(w, "Person", true, [CONTRACTS, ANYWHERE]);
    const { k, l } = tender(w, c);
    const until = l.tenderUntil;
    c.authority.status = "suspended";
    autoBook(w);
    expect([k.tendered, k.accepted]).toEqual([0, 0]);
    expect([l.status, l.tenderedTo, l.tenderUntil]).toEqual(["open", c.id, until]);
    c.authority.status = "active";
    autoBook(w);
    expect([k.tendered, k.accepted]).toEqual([1, 1]);
    expect(l.status).not.toBe("open");
    expect([l.tenderedTo, l.carrierId, l.truckId]).toEqual([0, c.id, truck.id]);
  });

  it("a bot's tender is recorded and closed before its booking, whether the booking is made or not, unchanged", () => {
    const w = world(ON);
    const { c, truck } = carrier(w, "Bot", false, [CONTRACTS, ANYWHERE]);
    const { k, l } = tender(w, c);
    c.authority.status = "suspended";
    expect(accept(w, c, truck, l)).toEqual({ ok: false, reason: "your authority isn't active" });
    expect([k.tendered, k.accepted, l.tenderedTo, l.tenderUntil, l.status]).toEqual([1, 1, 0, 0, "open"]);
    const second = tender(w, c);
    autoBook(w);
    expect([second.k.tendered, second.k.accepted, second.l.tenderedTo, second.l.status]).toEqual([1, 1, 0, "open"]);
  });

  it("off: a person's tender is recorded and closed before its booking, as before", () => {
    const w = world(TENDER_OFF);
    const { c, truck } = carrier(w, "Person", true, [CONTRACTS, ANYWHERE]);
    const { k, l } = tender(w, c);
    c.authority.status = "suspended";
    expect(accept(w, c, truck, l)).toEqual({ ok: false, reason: "your authority isn't active" });
    expect([k.tendered, k.accepted, l.tenderedTo, l.tenderUntil]).toEqual([1, 1, 0, 0]);
    const second = tender(w, c);
    autoBook(w);
    expect([second.k.tendered, second.k.accepted, second.l.tenderedTo]).toEqual([1, 1, 0]);
  });
});

describe("safety.maintenance.deferredAnyDay: a day closed on deferred maintenance counts for the week", () => {
  /**
   * A carrier whose idle truck has two defects; `deferDays` of the week's seven days closed on deferred maintenance, then
   * back to full before the weekly check. The week's maintenance records once the check has run, and the flag after it.
   */
  function week(cfg: EconomyConfig, deferDays: number, human = true) {
    const w = world(cfg, 41);
    const { c, truck } = carrier(w, "Shop", human);
    truck.defects = 2;
    const policy = (maintenance: "full" | "deferred") => expect(applyAction(w, c.id, { type: "set_compliance", policy: { hos: "legal", speed: "legal", maintenance } })).toEqual({ ok: true });
    if (deferDays > 0) policy("deferred");
    for (let h = 0; h < 7 * 24; h++) {
      if (deferDays < 7 && w.t === deferDays * DAY) policy("full");
      stepHour(w);
    }
    expect(w.t).toBe(7 * DAY); // the weekly check has run, at the seventh day's close
    return { records: c.safety.hidden.filter((x) => x.kind === "maintenance"), flag: c.deferredThisWeek, w, c, truck };
  }

  it("six days deferred and back to full before the weekly check: the week's skipped maintenance is recorded once, as a deferred week's", () => {
    const six = week(ON, 6);
    const seven = week(ON, 7);
    expect(six.records).toHaveLength(1);
    expect(six.records).toEqual(seven.records);
    expect(six.records[0]).toMatchObject({ kind: "maintenance", truckId: six.truck.id, day: 7 });
    expect(six.flag).toBeUndefined();
  });

  it("one day deferred is enough; a company that never defers records none", () => {
    expect(week(ON, 1).records).toHaveLength(1);
    expect(week(ON, 0).records).toHaveLength(0);
  });

  it("the flag is cleared at the weekly check: a following week on full maintenance records nothing more", () => {
    const { w, c } = week(ON, 6);
    for (let h = 0; h < 7 * 24; h++) stepHour(w);
    expect(c.safety.hidden.filter((x) => x.kind === "maintenance")).toHaveLength(1);
    expect(c.deferredThisWeek).toBeUndefined();
  });

  it("a bot's six days deferred, back to full at the check, record nothing, unchanged; nor does a bot's flag get set", () => {
    const bot = week(ON, 6, false);
    expect(bot.records).toHaveLength(0);
    expect(week(ON, 7, false).records).toHaveLength(1);
  });

  it("off: a person's six days deferred, back to full at the check, record nothing, as before", () => {
    expect(week(DEFER_OFF, 6).records).toHaveLength(0);
    expect(week(DEFER_OFF, 7).records).toHaveLength(1);
  });
});

describe("equipmentFinance.purchase.seizeAtDelivery: a defaulted loan's truck is taken when it delivers", () => {
  /**
   * A carrier's truck booked on the Dallas lane, with a second load booked ahead out of its destination, and a purchase loan
   * on the truck in `status`; stepped until the first load is delivered.
   */
  function haul(cfg: EconomyConfig, status: PurchaseLoan["status"], human = true) {
    const w = world(cfg, 53);
    const { c, truck } = carrier(w, "Hauler", human);
    const first = load(w);
    expect(book(w, c, truck, first)).toEqual({ ok: true });
    const next = load(w, {}, back);
    expect(book(w, c, truck, next)).toEqual({ ok: true });
    expect(truck.nextLoadId).toBe(next.id);
    const owed = truckValue(w, truck) + 5_000;
    const loan: PurchaseLoan = { id: 901, borrowerId: c.id, orderId: 0, truckId: truck.id, originalFd: owed, principalFd: owed, weeklyRate: 0, termWeeks: 52, stakeFd: 0, missed: 2, status };
    w.purchaseLoans.push(loan);
    const driver = w.staffByCompany.get(c.id)!.find((s) => s.owner)!;
    const trailer = hookedTrailer(w, truck);
    const claims = postedTo(w, "claim:");
    const failed = c.failed ?? 0;
    const seen = events(w);
    for (let h = 0; h < 96 && w.loads.get(first.id)?.status !== undefined; h++) stepHour(w);
    expect(w.loads.has(first.id)).toBe(false); // delivered
    const delivered = seen.findIndex((e) => e.kind === "delivered" && e.loadId === first.id);
    const done = seen[delivered] as Extract<GameEvent, { kind: "delivered" }>;
    return { w, c, truck, first, next, loan, driver, trailer, claims, failed, seen, delivered, done };
  }

  it("a person's truck on a defaulted loan delivers: the delivery is paid, then the lender takes the truck", () => {
    const { w, c, truck, first, loan, driver, trailer, seen, delivered, done } = haul(ON, "defaulted");
    expect(done.companyId).toBe(c.id);
    expect(done.grossFd).toBeCloseTo(2.0 * first.miles, 6);
    const taken = seen.findIndex((e) => e.kind === "notice" && e.topic === "fleet" && e.truckId === truck.id && e.text.startsWith(`The lender took Truck ${truck.id}`));
    expect(taken).toBeGreaterThan(delivered);
    expect([truck.status, truck.companyId, loan.seized]).toEqual(["retired", 0, true]);
    expect(c.delivered).toBe(1);
    expect(loan.status).not.toBe("defaulted");
    // The crew stays with the company without a truck; the truck's own trailer goes with it, off the company's books.
    expect(driver.truckId).toBe(0);
    expect(driver.companyId).toBe(c.id);
    expect(trailer?.lease).toBe("owned");
    expect(trailer!.companyId).toBe(0);
    expect(w.trailersByCompany.get(c.id) ?? []).not.toContain(trailer);
    expect(w.trucksByCompany.get(c.id)).not.toContain(truck);
    w.ledger.assertBalanced();
  });

  it("a load booked ahead for it goes back on the board, with no claim charged and no mark on the record", () => {
    const { w, c, truck, next, claims, failed, seen } = haul(ON, "defaulted");
    expect([next.status, next.carrierId, next.truckId, next.clearedRate, next.ahead]).toEqual(["open", null, null, 0, undefined]);
    expect(w.loads.get(next.id)).toBe(next);
    expect(next.releasedBy).toBeUndefined();
    expect(truck.nextLoadId).toBeUndefined();
    expect(claims()).toBe(0);
    expect(c.failed ?? 0).toBe(failed);
    expect(seen.some((e) => e.kind === "notice" && e.topic === "board" && e.companyId === c.id && e.text.includes(`Load #${next.id}`))).toBe(true);
  });

  it("a truck whose loan is not in default delivers and goes on to the load booked ahead", () => {
    const { c, truck, next, loan } = haul(ON, "active");
    expect(truck.companyId).toBe(c.id);
    expect(truck.status).not.toBe("retired");
    expect(next.status).not.toBe("open");
    expect([next.carrierId, next.truckId]).toEqual([c.id, truck.id]);
    expect(loan.status).toBe("active");
    expect(loan.seized).toBeUndefined();
  });

  it("a bot's truck on a defaulted loan delivers and goes on to its next load, unchanged", () => {
    const { c, truck, next, loan } = haul(ON, "defaulted", false);
    expect(truck.companyId).toBe(c.id);
    expect(next.status).not.toBe("open");
    expect([next.carrierId, next.truckId]).toEqual([c.id, truck.id]);
    expect(loan.seized).toBeUndefined();
  });

  it("off: a person's truck on a defaulted loan delivers and goes on to its next load, as before", () => {
    const { c, truck, next, loan } = haul(SEIZE_OFF, "defaulted");
    expect(truck.companyId).toBe(c.id);
    expect(next.status).not.toBe("open");
    expect([next.carrierId, next.truckId]).toEqual([c.id, truck.id]);
    expect(loan.seized).toBeUndefined();
  });
});

describe("equipmentFinance.purchase.seizeAtDelivery: the weekly check's taking of an idle truck holding a load booked ahead", () => {
  /** A carrier's idle truck holding a load booked ahead for it, on a defaulted loan; then the weekly loan check. */
  function weekly(cfg: EconomyConfig, human = true) {
    const w = world(cfg, 61);
    const { c, truck } = carrier(w, "Holder", human);
    const held = load(w, { status: "assigned", carrierId: c.id, truckId: truck.id, clearedRate: 2.0, ahead: true });
    truck.nextLoadId = held.id;
    const owed = truckValue(w, truck) + 5_000;
    const loan: PurchaseLoan = { id: 902, borrowerId: c.id, orderId: 0, truckId: truck.id, originalFd: owed, principalFd: owed, weeklyRate: 0, termWeeks: 52, stakeFd: 0, missed: 2, status: "defaulted" };
    w.purchaseLoans.push(loan);
    const claims = postedTo(w, "claim:");
    const failed = c.failed ?? 0;
    const seen = events(w);
    weeklyPurchaseLoans(w);
    const told = seen.some((e) => e.kind === "notice" && e.topic === "board" && e.companyId === c.id && e.text === `Load #${held.id}, booked ahead for Truck ${truck.id}, is back on the board because the lender took the truck. You don't owe a claim.`);
    return { w, c, truck, held, loan, claims, failed, told };
  }

  it("a person's: the truck is taken, the load is back on the board unassigned, no claim is charged, the notice is raised", () => {
    const { w, c, truck, held, loan, claims, failed, told } = weekly(ON);
    expect([truck.status, truck.companyId, loan.seized]).toEqual(["retired", 0, true]);
    expect([held.status, held.carrierId, held.truckId, held.clearedRate, held.ahead]).toEqual(["open", null, null, 0, undefined]);
    expect(w.loads.get(held.id)).toBe(held);
    expect(truck.nextLoadId).toBeUndefined();
    expect(claims()).toBe(0);
    expect(c.failed ?? 0).toBe(failed);
    expect(told).toBe(true);
  });

  it("a bot's: the truck is taken and the load stays as it was, unchanged", () => {
    const { truck, held, loan, told } = weekly(ON, false);
    expect([truck.status, loan.seized]).toEqual(["retired", true]);
    expect([held.status, held.truckId, held.ahead]).toEqual(["assigned", truck.id, true]);
    expect(told).toBe(false);
  });

  it("off: a person's truck is taken and the load stays as it was, as before", () => {
    const { truck, held, loan, told } = weekly(SEIZE_OFF);
    expect([truck.status, loan.seized]).toEqual(["retired", true]);
    expect([held.status, held.truckId, held.ahead]).toEqual(["assigned", truck.id, true]);
    expect(told).toBe(false);
  });
});

describe("the bots' world does not move", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
  function botsWorld(cfg: EconomyConfig): string {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_214 });
    populate(w, { freeOwnerOperators: 16, fleets: 3, brokers: 3 });
    for (let h = 0; h < 10 * 24; h++) stepHour(w, ruleBotHook);
    const books = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating, c.orders, c.reputation, c.safety, c.tenderAcceptance]);
    return sha(JSON.stringify({ t: w.t, next: w.nextLoadId, books, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, staff: w.staff, rng: w.rng, clears: w.clears, contracts: w.contracts, loans: w.purchaseLoans, accounts: [...w.ledger.accounts()] }));
  }

  it("a bots-only world on the live levers steps ten days the same with all three switches on and off", () => {
    const off = applyLevers(LIVE, { "contracts.acceptAfterBooking": false, "safety.maintenance.deferredAnyDay": false, "equipmentFinance.purchase.seizeAtDelivery": false });
    expect(botsWorld(LIVE)).toBe(botsWorld(off));
  }, 300_000);
});

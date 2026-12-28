import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { h } from "preact";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import {
  addTruck,
  backhaulReading,
  cardBreakEvenAt,
  companyAccount,
  createWorld,
  dispatcherFloorBasis,
  formCompany,
  fuelPrice,
  loadCash,
  newStaff,
  ownerDrawFd,
  placeLegMiles,
  seatDriver,
  teamOf,
  truckFloor,
  tripCost,
  type BackhaulMark,
  type Company,
  type DispatchLogEntry,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
} from "@lanes/engine";
import { leaseHold } from "../src/board.js";
import { HAUL } from "../src/copy-haul.js";
import { PENDING } from "../src/copy-pending.js";
import { breakdown } from "../src/explain.js";
import { fdFull, profitSigned } from "../src/format.js";
import { GAME_CONFIG, TestGame } from "../src/game.js";
import { backhaulLine, bidFloorRule, cashTakeLine, daysSaid, haulOf, heldAt, takeLine } from "../src/haulwords.js";
import { didLine, floorYours, lookLine, lookOnCash, wouldBookOf } from "../src/limitsui.js";
import { S } from "../src/state.js";
import { LoadsTable } from "../src/ui/panels/Loads.js";
import { faults } from "./helpguard.js";
import { all, draw, settle, withMiniDom } from "./minidom.js";

/**
 * Page batch P91: the backhaul rule's and the cash floor's lines say what the engine's figures are. 1: a booking or bid the
 * rule made names the truck's own floor for the load (the mark's ordinary floor), never the rule's least. 2: a rate at or
 * over the card's break-even is said in words, never "0.00/mi under". 3: where the lease holds part of a load's pay toward
 * the owner's own truck, the cash figure says so. 4: a floor under break-even names what took it there. 5: the look's line
 * on the cash basis says its floor and its figure are on cash. 6: the desk's bid floor line has its one exception. 7: the
 * laptop table's rows carry the Headhaul or Backhaul mark. 8: the owner's own share of the team's pay in the break-even.
 * With the switches off every line reads as before.
 */

const here = dirname(fileURLToPath(import.meta.url));
const src = (...p: string[]): string => readFileSync(join(here, "..", "src", ...p), "utf8");

const BASE: EconomyConfig = {
  ...applyLevers(GAME_CONFIG, { "freight.openMap.enabled": false }),
  breakdowns: { ...GAME_CONFIG.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...GAME_CONFIG.unlockLadder, enabled: false, beta: { ...GAME_CONFIG.unlockLadder.beta, enabled: false } },
  dispatcher: { ...GAME_CONFIG.dispatcher, limits: { ...GAME_CONFIG.dispatcher.limits, enabled: true, defaultRegionMi: null } },
};
const cfgWith = (backhaul: boolean, cashFloor: boolean, more: Record<string, unknown> = {}) =>
  applyLevers(BASE, { "dispatcher.backhaul.enabled": backhaul, "dispatcher.limits.cashFloor.enabled": cashFloor, ...more });
const net = buildNetwork(hubs, BASE);
const hubIdx = (id: string) => net.hubs.findIndex((x) => x.id === id);
const DAL = hubIdx("DAL");
const HOU = hubIdx("HOU");
const DAY = BASE.time.gameMinutesPerDay;
const HOUR = 60;
const HOME: StandingOrder = { kind: "homeTime", afterDays: 21, restDays: 5 };
const BIDS: StandingOrder = { kind: "bid", maxDeadheadMi: 150, price: { mode: "breakEvenPlus", pct: 0 } };
const BOOK: StandingOrder = { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 150 };
const floorOrder = (cheapOut: boolean, pct = 0): StandingOrder => ({ kind: "floor", breakEvenPlusPct: pct, ...(cheapOut ? { cheapOut: true } : {}) });

function setIndex(w: World, hub: number, v: number): void {
  w.reloadIndex[hub * 3] = v;
  w.reloadMean[0] = 1;
}

/** A world with no loads at a round's minute; Dallas slow for vans, Houston less so, the rest even. */
function world(cfg: EconomyConfig): World {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 11 });
  w.loads.clear();
  w.t = 2 * DAY + 6 * HOUR;
  for (let i = 0; i < net.hubs.length; i++) setIndex(w, i, 1);
  setIndex(w, DAL, 0.3);
  setIndex(w, HOU, 0.6);
  return w;
}

function company(w: World, orders: StandingOrder[]): Company {
  const c = formCompany(w, { name: "Mine", role: "carrier", homeHubId: "ATL", strategy: "test", orders: [], freePath: false, human: true });
  c.orders = orders;
  c.firstHandBidDay = 0;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000 - w.ledger.balance(companyAccount(c.id)), "test");
  c.authority.since -= 400;
  return c;
}

/** An owned van at `hub`, idle `idleFor` minutes, driven by its owner. */
function truckAt(w: World, c: Company, hub: number, idleFor: number): Truck {
  const truck = addTruck(w, c, "owned", "workhorse", "van");
  let s = w.staffByCompany.get(c.id)!.find((x) => x.owner && !x.truckId);
  if (!s) {
    s = newStaff(w, "driver", 0.6, 0.6);
    s.status = "employed";
    s.companyId = c.id;
    s.owner = true;
    s.pay = w.cfg.labor.owner.driverPayPerMile;
    w.staffByCompany.get(c.id)!.push(s);
  }
  seatDriver(w, s, truck);
  truck.place = truck.targetPlace = PLACE_OF_HUB[hub]!;
  truck.hub = truck.targetHub = hub;
  truck.idleSinceT = w.t - idleFor;
  return truck;
}

/** The truck as a lease that still holds a share of each load's pay toward the owner's own truck. */
function holdsToward(t: Truck): void {
  t.lease = "npc";
  t.depositDueFd = 20_000;
  t.depositFd = 0;
}

function load(w: World, from: number, to: number): Load {
  const fromPlace = PLACE_OF_HUB[from]!;
  const toPlace = PLACE_OF_HUB[to]!;
  const miles = Math.round(placeLegMiles(w, fromPlace, toPlace));
  const lane = net.lanes.find((l) => l.origin === from && l.dest === to);
  const l: Load = {
    id: w.nextLoadId++, laneId: lane?.id ?? 0, origin: from, dest: to, miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: 30, bookNow: 30,
    postedRound: w.round + 1, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: fromPlace, destPlace: toPlace, appointmentT: 1e12, slotT: 0, routeHours: miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
  };
  w.loads.set(l.id, l);
  return l;
}
const priceAt = (L: Load, rate: number) => {
  L.ceiling = L.bookNow = rate;
};

function setUp(backhaul: boolean, cashFloor: boolean, idleFor = 0, cheapOut = true, more: Record<string, unknown> = {}, pct = 0) {
  const w = world(cfgWith(backhaul, cashFloor, more));
  const c = company(w, [HOME, BIDS, floorOrder(cheapOut, pct)]);
  const truck = truckAt(w, c, DAL, idleFor);
  const L = load(w, DAL, HOU);
  const card = cardBreakEvenAt(w, truck, L, teamOf(w, c), fuelPrice(w));
  return { w, c, truck, L, card };
}

/** A mark as the engine writes it, its figures given. */
const mark = (m: Partial<BackhaulMark>): BackhaulMark => ({ breakEven: 2.5, ordinary: 2.3, least: 1.23, bound: "emptyRun", hereHub: DAL, waitHereDays: 4, waitThereDays: 3.5, savedDays: 0.5, emptyRunFd: 340, cashFd: 125, ...m });

/** A booking at Book now the rule made, as the log keeps it. */
const bookEntry = (w: World, L: Load, rate: number, m: BackhaulMark | undefined, floorRate = 1.23): DispatchLogEntry =>
  ({ kind: "book", t: w.t, truckId: 1, loadId: L.id, via: "bookNow", rate, bookNow: rate, floorRate, netFd: -188, profitFd: -188, fromPlace: L.originPlace, toPlace: L.destPlace, ...(m ? { backhaul: m } : {}) }) as unknown as DispatchLogEntry;

/** A won or lost bid the rule priced, as the log keeps it. */
const bidEntry = (w: World, L: Load, rate: number, m: BackhaulMark | undefined, result: "won" | "lost", bookNow: number): DispatchLogEntry =>
  ({ kind: "bid", t: w.t, round: w.round, truckId: 1, loadId: L.id, order: 1, atFloor: true, result, rate, bookNow, floorRate: 1.23, netFd: 40, profitFd: 40, dhMi: 0, fromPlace: L.originPlace, toPlace: L.destPlace, ...(result === "lost" ? { lostTo: { companyId: 9_999, rate: rate - 0.2, name: "Rival" } } : {}), ...(m ? { backhaul: m } : {}) }) as unknown as DispatchLogEntry;

/** The same entry read with every switch off. */
function switchedOff<T>(w: World, read: () => T): T {
  const was = w.cfg;
  w.cfg = applyLevers(was, { "dispatcher.backhaul.enabled": false, "dispatcher.limits.cashFloor.enabled": false });
  try {
    return read();
  } finally {
    w.cfg = was;
  }
}

const session = (w: World, c: Company) => ({ w, player: c, carrier: c, kind: "test" }) as never;
const HTML_CLASSES = ["HTMLElement", "HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement", "HTMLButtonElement"];
const hadHtml = new Set(HTML_CLASSES.filter((k) => k in globalThis));
const was = { game: S.game, selTruck: S.selTruck };
beforeAll(() => {
  const gl = globalThis as Record<string, unknown>;
  if (!("localStorage" in gl) || !gl.localStorage) {
    const m = new Map<string, string>();
    gl.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  }
  for (const k of HTML_CLASSES) if (!(k in gl)) gl[k] = class {};
});
afterEach(() => {
  S.game = was.game;
  S.selTruck = was.selTruck;
});
afterAll(() => {
  for (const k of HTML_CLASSES) if (!hadHtml.has(k)) delete (globalThis as Record<string, unknown>)[k];
});

// --- 1. The rule's log line names the truck's own floor ------------------------------------------------------------------

describe("1: a booking or bid the rule made names the truck's own floor for the load, never the rule's least", () => {
  it("a booking under break-even: under your floor of the mark's ordinary floor, then the cheap way out", () => {
    const { w, c, L } = setUp(true, false);
    S.game = session(w, c);
    const m = mark({});
    const line = didLine(w, c, bookEntry(w, L, 2.06, m))!;
    expect(line).toContain(`profit about −188 FD, under your floor of 2.30. A cheap way out: 0.44/mi under break-even, adding +125 FD to cash and saving about half a day of waiting. Driving there empty would have cost 340 FD.`);
    expect(line).not.toContain("clearing");
    expect(line).not.toContain("1.23");
    // A Book now that does not show under the ordinary floor (an order's margin or the wait held it): no figure.
    expect(didLine(w, c, bookEntry(w, L, 2.3, m))).toContain(", under what your floor asked for it. A cheap way out:");
    // With the switch off: today's line, at the entry's floorRate, as an entry with no mark reads.
    const off = switchedOff(w, () => didLine(w, c, bookEntry(w, L, 2.06, m)))!;
    expect(off).toBe(switchedOff(w, () => didLine(w, c, bookEntry(w, L, 2.06, undefined))));
    expect(off.endsWith(": profit about −188 FD, clearing your floor of 1.23")).toBe(true);
    // An entry with no mark reads as before with the switches on.
    expect(didLine(w, c, bookEntry(w, L, 2.06, undefined))).toContain("clearing your floor of 1.23");
  });

  it("a bid the rule priced names the ordinary floor against its Book now, and a lost one at the rule's least says so", () => {
    const { w, c, L } = setUp(true, false);
    S.game = session(w, c);
    const m = mark({});
    const won = didLine(w, c, bidEntry(w, L, 2.06, m, "won", 2.2))!;
    expect(won).toContain(" (its Book now 2.20 was under your floor of 2.30)");
    expect(won).not.toContain("your floor of 1.23");
    expect(won).toContain("A cheap way out: 0.44/mi under break-even");
    const lost = didLine(w, c, bidEntry(w, L, 2.06, m, "lost", 2.2))!;
    expect(lost.endsWith(HAUL.didAtLeast)).toBe(true);
    expect(lost).not.toContain(PENDING.didAtFloor);
    // Off: today's words, the entry's floorRate and "Your bid was your floor".
    const off = switchedOff(w, () => didLine(w, c, bidEntry(w, L, 2.06, m, "lost", 2.2))!);
    expect(off).toBe(switchedOff(w, () => didLine(w, c, bidEntry(w, L, 2.06, undefined, "lost", 2.2))));
    expect(off).not.toContain("2.30");
    expect(off.endsWith(PENDING.didAtFloor)).toBe(true);
  });
});

// --- 2. At or over break-even --------------------------------------------------------------------------------------------

describe("2: a rate at or over the card's break-even is said in words, never 0.00/mi under", () => {
  it("the log, the card's take line and the cash take line", () => {
    const { w, c, truck, L } = setUp(true, false);
    S.game = session(w, c);
    const over = mark({ breakEven: 2.3, ordinary: 2.6, cashFd: 654, emptyRunFd: 729 });
    const atBe = mark({ breakEven: 2.478, ordinary: 2.6, cashFd: 654, emptyRunFd: 729 });
    expect(didLine(w, c, bookEntry(w, L, 2.48, over))).toContain(" A cheap way out: it cleared break-even but not your floor, adding +654 FD to cash and saving about half a day of waiting. Driving there empty would have cost 729 FD.");
    expect(didLine(w, c, bookEntry(w, L, 2.48, atBe))).toContain(" A cheap way out: at break-even, adding +654 FD to cash");
    expect(takeLine(w, c, truck, L, 2.48, over)).toBe("A cheap way out: it clears break-even but not your floor, and it adds +654 FD to cash, saves about half a day of waiting and beats spending 729 FD to drive there empty.");
    expect(takeLine(w, c, truck, L, 2.48, atBe)).toBe("A cheap way out: at break-even, and it adds +654 FD to cash, saves about half a day of waiting and beats spending 729 FD to drive there empty.");
    for (const x of [didLine(w, c, bookEntry(w, L, 2.48, over)), didLine(w, c, bookEntry(w, L, 2.48, atBe)), takeLine(w, c, truck, L, 2.48, over), takeLine(w, c, truck, L, 2.48, atBe)]) expect(x).not.toContain("0.00/mi");
    // A rate at or over the truck's own floor for the load (the mark's ordinary floor): no "but not your floor".
    const overFloor = mark({ breakEven: 2.3, ordinary: 2.4, cashFd: 654, emptyRunFd: 729 });
    const logged = didLine(w, c, bookEntry(w, L, 2.48, overFloor))!;
    expect(logged).toContain("under what your floor asked for it");
    expect(logged).toContain(" A cheap way out: it cleared break-even, adding +654 FD to cash and saving about half a day of waiting. Driving there empty would have cost 729 FD.");
    expect(logged).not.toContain("but not your floor");
    expect(takeLine(w, c, truck, L, 2.48, overFloor)).toBe("A cheap way out: it clears break-even, and it adds +654 FD to cash, saves about half a day of waiting and beats spending 729 FD to drive there empty.");
    // Under break-even it reads as before.
    expect(backhaulLine(w, mark({ breakEven: 2.5, cashFd: 240, emptyRunFd: 610 }), 2.1)).toBe("A cheap way out: 0.40/mi under break-even, but it adds +240 FD to cash, saves about half a day of waiting and beats spending 610 FD to drive there empty.");
  });

  it("the cash take line draws nothing at a rate that rounds to break-even", () => {
    const { w, c, truck, L } = setUp(false, true, 30 * HOUR, false);
    const r = backhaulReading(w, truck, L)!;
    expect(cashTakeLine(w, c, truck, L, r.breakEven - 0.004)).toBeNull();
    expect(cashTakeLine(w, c, truck, L, r.breakEven + 0.2)).toBeNull();
    expect(cashTakeLine(w, c, truck, L, r.breakEven - 0.4)).toContain("0.40/mi under its full break-even");
  });
});

// --- 3. Money held toward the owner's own truck --------------------------------------------------------------------------

describe("3: where the lease holds part of a load's pay toward the owner's own truck, the cash figure says so", () => {
  it("the take lines give the held figure from the page's reader and what it leaves; an owned truck's lines are unchanged", () => {
    const { w, c, truck, L } = setUp(true, true, 30 * HOUR, true);
    const m = mark({ breakEven: 2.5, cashFd: 240, emptyRunFd: 610 });
    const plain = takeLine(w, c, truck, L, 2.1, m)!;
    expect(plain).toBe("A cheap way out: 0.40/mi under break-even, but it adds +240 FD to cash, saves about half a day of waiting and beats spending 610 FD to drive there empty.");
    holdsToward(truck);
    const held = Math.round(leaseHold(w, truck, 2.1 * L.miles));
    expect(held).toBeGreaterThan(0);
    expect(heldAt(w, truck, L, 2.1)).toBe(held);
    expect(takeLine(w, c, truck, L, 2.1, m)).toBe(`A cheap way out: 0.40/mi under break-even, but it adds +240 FD to cash (${fdFull(held)} of its pay is held toward your own truck and is still yours, which leaves ${profitSigned(240 - held)} FD for your account), saves about half a day of waiting and beats spending 610 FD to drive there empty.`);
    const costs = mark({ cashFd: -180, emptyRunFd: 610, savedDays: 3 });
    expect(backhaulLine(w, costs, 1, false, held)).toBe(`A cheap way out: it takes 180 FD from cash (${fdFull(held)} of its pay is held toward your own truck and is still yours, which leaves ${profitSigned(-180 - held)} FD for your account), compared with 610 FD to drive there empty, and it saves about 3 days of waiting.`);
    // The cash take line (the truck on the cash basis, no mark).
    const r = backhaulReading(w, truck, L)!;
    const rate = (r.cashBreakEven + r.breakEven) / 2;
    const adds = loadCash(w, truck, L, rate).addsFd;
    expect(cashTakeLine(w, c, truck, L, rate)).toBe(HAUL.cashTake((r.breakEven - rate).toFixed(2), profitSigned(adds), HAUL.heldFig(fdFull(heldAt(w, truck, L, rate)), profitSigned(Math.round(adds) - heldAt(w, truck, L, rate)))));
    expect(cashTakeLine(w, c, truck, L, rate, undefined, true)).toBe(HAUL.cashTake((r.breakEven - rate).toFixed(2), profitSigned(adds)));
  });

  it("the log says part of its pay is held, with no figure (the entry keeps none); an owned truck's log line is unchanged", () => {
    const { w, c, truck, L } = setUp(true, false);
    S.game = session(w, c);
    const m = mark({});
    const owned = didLine(w, c, bookEntry(w, L, 2.06, m))!;
    expect(owned).not.toContain("held toward");
    holdsToward(truck);
    expect(didLine(w, c, bookEntry(w, L, 2.06, m))).toBe(owned.replace("adding +125 FD to cash", `adding +125 FD to cash${HAUL.heldPart}`));
    expect(HAUL.heldPart).toBe(" (part of its pay is held toward your own truck and is still yours)");
  });

  it("docs batch W91: where the mark keeps what the lease held (BackhaulMark.heldFd), the log gives the figure in the cards' words, whatever the truck holds now", () => {
    const { w, c, truck, L } = setUp(true, false);
    S.game = session(w, c);
    const plain = didLine(w, c, bookEntry(w, L, 2.06, mark({})))!;
    const held = mark({ heldFd: 40.4 });
    const fig = HAUL.heldFig(fdFull(40), profitSigned(125 - 40));
    expect(fig).toBe(" (40 of its pay is held toward your own truck and is still yours, which leaves +85 FD for your account)");
    // An owned truck now: the figure is the one the mark kept, from the load's pay when the rule took it.
    expect(didLine(w, c, bookEntry(w, L, 2.06, held))).toBe(plain.replace("adding +125 FD to cash", `adding +125 FD to cash${fig}`));
    holdsToward(truck);
    expect(didLine(w, c, bookEntry(w, L, 2.06, held))).toBe(plain.replace("adding +125 FD to cash", `adding +125 FD to cash${fig}`));
    expect(didLine(w, c, bookEntry(w, L, 2.06, held))).not.toContain(HAUL.heldPart);
    // A won bid the rule priced says the same.
    const won = didLine(w, c, bidEntry(w, L, 2.06, held, "won", 2.2))!;
    expect(won).toContain(`adding +125 FD to cash${fig}`);
    // A mark that took cash: the figure follows "takes", what it leaves read from the cash figure.
    const takes = didLine(w, c, bookEntry(w, L, 2.06, mark({ cashFd: -60, heldFd: 40 })))!;
    expect(takes).toContain(HAUL.heldFig(fdFull(40), profitSigned(-60 - 40)));
    // With the rule off the log line has no cheap way out, so no held clause either.
    expect(switchedOff(w, () => didLine(w, c, bookEntry(w, L, 2.06, held)))).not.toContain("held toward");
  });
});

// --- 4. The cause in the floor's bracket ---------------------------------------------------------------------------------

describe("4: a floor under break-even names what took it there", () => {
  it("tick off, the cash floor on and the truck sat: the cash basis, not the cheap way out", () => {
    for (const backhaul of [false, true]) {
      const { w, c, truck, L, card } = setUp(backhaul, true, 29 * HOUR, false, {}, 4);
      expect(dispatcherFloorBasis(w, c, truck).why).toBe("sat");
      const floor = truckFloor(w, c, truck, L, card);
      expect(floor).toBeLessThan(card - 0.01);
      const words = floorYours(w, c, truck, floor, card, L)!;
      expect(words).toContain(`; ${HAUL.underCash}`);
      expect(words).not.toContain("cheap way out");
      expect(words.startsWith("eased from your +400%: no load for")).toBe(true);
    }
  });

  it("the backhaul rule's least, where the reading took it", () => {
    const { w, c, truck, L, card } = setUp(true, false, 0, true, { "dispatcher.limits.readersFloor.enabled": true });
    priceAt(L, 0.85 * card);
    const r = backhaulReading(w, truck, L)!;
    expect(r.bound).not.toBe("ordinary");
    const floor = truckFloor(w, c, truck, L, card);
    expect(floor).toBeLessThan(r.ordinary - 0.01);
    expect(floorYours(w, c, truck, floor, card, L)).toBe(HAUL.underRule);
  });

  it("with the switches off, the cheap way out's own words, as today", () => {
    const { w, c, truck, L, card } = setUp(false, false, 30 * HOUR, true, { "dispatcher.limits.readersFloor.enabled": true }, 0.2);
    const floor = truckFloor(w, c, truck, L, card);
    expect(floor).toBeLessThan(card - 0.01);
    const today = floorYours(w, c, truck, floor, card);
    expect(floorYours(w, c, truck, floor, card, L)).toBe(today);
    expect(today).toContain("under break-even with Cheap way out on");
    expect(PENDING.limitsFloorEased(20, "no load for 1 d", false, true)).toBe("eased from your +20%: no load for 1 d; under break-even with Cheap way out on");
    expect(PENDING.floorCheapOut("1.16")).toBe("1.16/mi, under break-even with Cheap way out on");
    expect(PENDING.floorCheapOut("1.16", HAUL.underCash)).toBe("1.16/mi, under break-even, because it now takes any load that adds cash");
  });
});

// --- 5. The look's line on the cash basis ----------------------------------------------------------------------------------

describe("5: the look's line says its floor and its figure are on cash costs", () => {
  const LOOK = { "dispatcher.limits.bookNowFirst.enabled": true };
  const look = (cashFloor: boolean, held: boolean) => {
    const s = setUp(false, cashFloor, 30 * HOUR, false, LOOK);
    s.c.orders = [...s.c.orders, BOOK];
    if (held) holdsToward(s.truck);
    priceAt(s.L, s.card * 1.3);
    S.game = session(s.w, s.c);
    const b = wouldBookOf(s.w, s.c, s.truck)!;
    expect(b).not.toBeNull();
    return { ...s, b, line: lookLine(s.w, s.c, s.truck, false)! };
  };

  it("on the cash basis: the floor on cash costs and what the load adds to cash", () => {
    const { w, c, truck, b, line } = look(true, false);
    expect(lookOnCash(w, c, truck, b)).toBe(true);
    expect(line).toContain(` mi empty, over your ${b.floorRate.toFixed(2)} floor on cash costs: it adds about ${profitSigned(b.profitFd)} FD to cash if no one books it first.`);
  });

  it("with part of its pay held toward the owner's own truck: the held figure at Book now and what it leaves", () => {
    const { w, truck, L, b, line } = look(true, true);
    const held = heldAt(w, truck, L, b.bookNow);
    expect(held).toBeGreaterThan(0);
    expect(line).toContain(`: it adds about ${profitSigned(b.profitFd)} FD to cash (${fdFull(held)} of its pay is held toward your own truck and is still yours, which leaves ${profitSigned(Math.round(b.profitFd) - held)} FD for your account) if no one books it first.`);
  });

  it("off the cash basis: the line as today, its figure the profit", () => {
    const { w, c, truck, b, line } = look(false, true);
    expect(lookOnCash(w, c, truck, b)).toBe(false);
    expect(line).toContain(`over your ${b.floorRate.toFixed(2)} floor: about ${profitSigned(b.profitFd)} if no one books it first.`);
    expect(line).not.toContain("cash");
    expect(PENDING.lookBooks("Fri 08:00", false, "A → B", "2.80", "12", "2.35", "+1,412", false, null, false, false, null, null)).toBe(PENDING.lookBooks("Fri 08:00", false, "A → B", "2.80", "12", "2.35", "+1,412", false, null, false));
  });

  it("a load the rule books names the truck's own floor it is under, never the rule's least", () => {
    expect(PENDING.lookBooks("Fri 08:00", false, "A → B", "2.06", "12", "1.23", "−188", false, null, false, false, null, { rule: HAUL.lookRuleUnder("2.30") })).toBe("At Fri 08:00 your dispatcher books A → B at Book now, 2.06/mi, 12 mi empty, under your 2.30 floor: about −188 if no one books it first.");
  });
});

// --- 6. The desk's bid floor line ------------------------------------------------------------------------------------------

describe("6: the desk's 'never bids under your floor' line carries its one exception with the rule on and the tick", () => {
  it("only with dispatcher.backhaul on and the cheap way out ticked", () => {
    for (const on of [false, true]) {
      const { w } = setUp(on, false);
      expect(bidFloorRule(w, true)).toBe(on ? HAUL.bidFloorRule : null);
      expect(bidFloorRule(w, false)).toBeNull();
    }
    expect(HAUL.bidFloorRule).toBe("The one exception is your cheap way out: a load that pays under your floor but heads toward a town where the truck won't wait as long.");
    const desk = src("ui", "panels", "Dispatcher.tsx");
    expect(desk).toContain('{(bid?.price.mode ?? "clearsNear") === "clearsNear" ? <p class="muted small bidfloorline">{PENDING.bidFloorLine}</p> : null}');
    expect(desk).toMatch(/bidFloorRule\(w, limits && tick\("o-cheapout", f0\.cheapOut\)\) \? <p class="muted small bidfloorrule">/);
  });
});

// --- 7. The laptop table's mark -------------------------------------------------------------------------------------------

describe("7: the laptop table's rows carry the Headhaul or Backhaul mark", () => {
  let g: TestGame;
  beforeAll(async () => {
    g = await TestGame.create(undefined, undefined, 9_191);
  }, 120_000);

  it("the board's small mark in the load cell where the engine gives one; none where it gives none", async () => {
    const c = g.join("Table Freight", "oo", "DAL")!;
    const w = g.w;
    g.w.ledger.post(w.t, "faucet:test", companyAccount(c.id), 100_000, "test");
    S.game = g as never;
    S.selTruck = w.trucksByCompany.get(c.id)![0]!.id;
    const eqs = ["van", "reefer", "flatbed"] as const;
    const setAll = (odds: (hub: number) => number) => {
      for (let i = 0; i < w.net.hubs.length; i++) for (let e = 0; e < eqs.length; e++) w.reloadIndex[i * 3 + e] = odds(i) / w.net.hubs[i]!.imbalance[eqs[e]!];
      for (let e = 0; e < eqs.length; e++) w.reloadMean[e] = 1;
    };
    const marks = async (): Promise<string[]> => {
      let out: string[] = [];
      await withMiniDom(async (root) => {
        draw(root, h(LoadsTable, null));
        await settle();
        const rows = all(root).filter((e) => e.localName === "tr");
        expect(rows.length).toBeGreaterThan(1);
        const m = all(root).filter((e) => (e.getAttribute("class") ?? "").split(" ").includes("haulmark"));
        out = m.map((e) => `${e.getAttribute("class")}|${e.textContent}|${e.getAttribute("data-help")}`);
        expect(faults(root)).toEqual([]);
      });
      return out;
    };
    // Every market the same word: no load carries a mark, and the table draws none.
    setAll(() => 1);
    expect([...w.loads.values()].filter((l) => l.status === "open").every((l) => haulOf(w, l) === null)).toBe(true);
    expect(await marks()).toEqual([]);
    // Markets of two words: the loads between them carry one, and the table's rows draw it small, with its help line.
    setAll((i) => (i % 2 ? 0.3 : 3));
    expect([...w.loads.values()].some((l) => l.status === "open" && haulOf(w, l) !== null)).toBe(true);
    const got = await marks();
    expect(got.length).toBeGreaterThan(0);
    for (const x of got) expect([`haulmark backhaul small|${HAUL.word.backhaul}|load.backhaul`, `haulmark headhaul small|${HAUL.word.headhaul}|load.headhaul`]).toContain(x);
    expect(src("ui", "panels", "Loads.tsx")).toContain("{!r.block && haulOf(w, l) !== null ? (");
  }, 120_000);
});

// --- 8. The owner's own share of the team's pay ----------------------------------------------------------------------------

describe("8: the break-even's parts with the owner in one seat of a team", () => {
  /** The owner's van with a hired co-driver; labor.owner.drawOwnShare `on`. */
  function team(on: boolean, teamed = true) {
    const s = setUp(false, false, 0, false, { "labor.owner.drawOwnShare.enabled": on });
    if (teamed) {
      const hired = newStaff(s.w, "driver", 0.6, 0.6);
      hired.status = "employed";
      hired.companyId = s.c.id;
      hired.pay = 0.62;
      s.w.staffByCompany.get(s.c.id)!.push(hired);
      seatDriver(s.w, hired, s.truck, true);
      expect(s.truck.coDriverId).toBe(hired.id);
    }
    return s;
  }
  const rowsOf = (w: World, c: Company, t: Truck, L: Load) => breakdown(w, c, "truck.breakEven", { truckId: t.id, loadId: L.id })!;

  it("on: the owner's own share under the draw's label and the rest under the drivers' pay, the total the card's", () => {
    const off = team(false);
    const on = team(true);
    const bOff = rowsOf(off.w, off.c, off.truck, off.L);
    const bOn = rowsOf(on.w, on.c, on.truck, on.L);
    const labels = (b: typeof bOn) => b.rows.map((r) => r.label);
    expect(labels(bOff)).toContain("Your draw as the driver (stays with you)");
    expect(labels(bOff)).not.toContain("Driver's pay");
    expect(labels(bOn)).toContain("Your draw as the driver (stays with you)");
    expect(labels(bOn)).toContain("Driver's pay");
    expect(labels(bOn).indexOf("Driver's pay")).toBe(labels(bOn).indexOf("Your draw as the driver (stays with you)") + 1);
    expect(bOn.total.value).toBe(bOff.total.value);
    // The two rows add to the team's pay, and the draw's row is the owner's own share (economics.ts ownerDrawFd).
    const w = on.w;
    const per = (fd: number) => fd / on.L.miles;
    const draw = ownerDrawFd(w, on.truck, 1_000);
    const all1000 = tripCost(w.cfg, on.truck, fuelPrice(w), 1_000, on.L.miles).wages;
    expect(draw).toBeGreaterThan(0);
    expect(draw).toBeLessThan(all1000);
    const val = (label: string) => Number(bOn.rows.find((r) => r.label === label)!.value.replace("/mi", "").replace("−", "-"));
    const whole = Number(bOff.rows.find((r) => r.label === "Your draw as the driver (stays with you)")!.value.replace("/mi", ""));
    expect(val("Your draw as the driver (stays with you)") + val("Driver's pay")).toBeCloseTo(whole, 1);
    expect(val("Your draw as the driver (stays with you)") / whole).toBeCloseTo(draw / all1000, 1);
    void per;
  });

  it("a solo owner and the switch off read as today", () => {
    for (const on of [false, true]) {
      const solo = team(on, false);
      const b = rowsOf(solo.w, solo.c, solo.truck, solo.L);
      expect(b.rows.map((r) => r.label).filter((l) => l === "Your draw as the driver (stays with you)" || l === "Driver's pay")).toEqual(["Your draw as the driver (stays with you)"]);
    }
  });
});

void daysSaid;

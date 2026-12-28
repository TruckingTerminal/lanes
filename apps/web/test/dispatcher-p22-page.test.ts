import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { dispatchLogOf, dispatcherWouldBid, freeTimesOf, hubMiles, nextLookT, placeLegMiles, placeOfHub, roundT, weekRent, type Company, type DispatchLogEntry, type Load, type StandingOrder, type Truck, type World } from "@lanes/engine";
import { PENDING, fitsSix, lines44 } from "../src/copy-pending.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { ledgerFd, minimumWhole } from "../src/ledger.js";
import { defaultsTap, didLine, insteadLine, lookLine, nextLookHH, placeWithState, roundHH, wouldBidOf, wouldBookOf } from "../src/limitsui.js";
import { wholeLine, type PayLine } from "../src/rolling.js";
import { creditWhole, homeMinimumDue, leaseLine, leaseMinimumLine, leaseWeekPaid, satRentLine } from "../src/sitsui.js";
import { S } from "../src/state.js";
import { whenAt } from "../src/windowsui.js";
import { fdFull } from "../src/format.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P22 (2026-12-12): what a QA worker's browser check at 375 px found wrong in the P21 build. The Leave-it line
 * holds to six lines with the longest lane and figures; a truck on a job not yet planned is told its looks book from the
 * planning window; the week's lease minimum reads one way everywhere; the log's words; three smaller lines.
 */
const here = dirname(fileURLToPath(import.meta.url));
const src = (...p: string[]): string => readFileSync(join(here, "..", "src", ...p), "utf8");
const SIX = 264;
const noEmDash = (s: string): void => expect(s).not.toContain("—");
const D = 24 * 60;

async function game(seed = 7_221): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P22 Freight", "oo", "LAX")!;
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  return { g, c, truck };
}
const withGame = async <T,>(g: TestGame, run: () => T | Promise<T>): Promise<T> => {
  const g0 = globalThis as { window?: unknown; localStorage?: unknown };
  const hadWindow = "window" in g0;
  const hadStore = "localStorage" in g0;
  if (!hadWindow) g0.window = { setTimeout: () => 0, clearTimeout: () => undefined, matchMedia: () => ({ matches: false }) };
  if (!hadStore) {
    const m = new Map<string, string>();
    g0.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  }
  S.game = g as never;
  try {
    return await run();
  } finally {
    S.game = null;
    S.toast = null;
    S.confirm = null;
    S.tapConfirm = null;
    if (!hadWindow) delete g0.window;
    if (!hadStore) delete g0.localStorage;
  }
};
/** A truck with the dispatcher on: the first rules at 180 mi, a floor at break-even, the region anywhere, the order to book. */
async function sitting(seed?: number, book = true): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const x = await game(seed);
  x.c.firstHandBidDay = 0;
  const keep = PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "floor" && o.kind !== "region" && o.kind !== "bookNow").map((o) => (o.kind === "bid" ? { ...o, maxDeadheadMi: 180 } : o));
  const orders: StandingOrder[] = [...keep, ...(book ? [{ kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 180 } as StandingOrder] : []), { kind: "floor", breakEvenPlusPct: 0 }, { kind: "region", radiusMi: null }];
  expect(x.g.act({ type: "set_standing_orders", orders }).ok).toBe(true);
  return x;
}
function loadAt(g: TestGame, truck: Truck, hub: number, x: Partial<Load> = {}, nth = 0): Load {
  const w = g.w;
  const lane = w.net.lanes.filter((y) => y.origin === hub && y.dest !== hub)[nth]!;
  const from = placeOfHub(hub);
  const to = placeOfHub(lane.dest);
  const miles = Math.round(placeLegMiles(w, from, to));
  const l = {
    id: w.nextLoadId++, laneId: lane.id, origin: lane.origin, dest: lane.dest, miles, equipment: truck.trailer,
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: 30, bookNow: 29,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: from, destPlace: to, appointmentT: 1e12, slotT: 0, routeHours: miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...x,
  } as Load;
  w.loads.set(l.id, l);
  return l;
}
const clearBoard = (g: TestGame): void => {
  for (const [id, l] of g.w.loads) if (l.status === "open") g.w.loads.delete(id);
};
/** The two longest places with their states in the world's places data, longest first. */
const longestPlaces = (w: World): [string, string] => {
  const all = w.net.places.map((_, i) => placeWithState(w, i)).sort((a, b) => b.length - a.length);
  return [all[0]!, all[1]!];
};

describe("P22 item 1: every form of the Leave-it line fits six lines with the longest lane and figures", () => {
  it("each form, built with the longest inputs, holds to 264 characters and six lines at 44", async () => {
    const { g } = await game();
    const w = g.w;
    const [a, b] = longestPlaces(w);
    expect(a.length).toBeGreaterThanOrEqual(35);
    const lane = `${a} → ${b}`;
    // Times: a look or a round's answer is within the round (12 h), so never dated (windowsui.ts whenAt dates a time six or
    // more days off); a free time, a run home, a planner's start or a days-off clock can be days off, so dated.
    const now = "Wed 18:00";
    const far = whenAt(w, w.t + 8 * D + 18 * 60);
    expect(far).toMatch(/^\w{3} \w{3} \d+ \d\d:00$/);
    // The longest rules: the home rule's lead days with the longest home, the floor at the form's most (500%) eased by the
    // longer cause at home, the reach at the cap with the owner's figure and why it grows.
    const where = PENDING.limitsWhereNoFarther(a, fdFull(w.cfg.map.nearbyRadiusMi));
    const eased = PENDING.easedByThen(PENDING.limitsFloorEased(500, PENDING.easedAwayHome, true));
    const floor = PENDING.limitsFloorWords(500);
    const reach = PENDING.nextReachByThen("600", 24);
    const rules = PENDING.insteadRules(where, floor, "800", reach, eased, true);
    expect(fitsSix(rules)).toBe(false);
    const top = { lane, rate: "about 10.00", profit: "+10,000" };
    const skip = PENDING.sitMayBeSkipped;
    const look = { first: far, every: 2, margin: "500%" };
    const forms: Record<string, string> = {
      off: PENDING.nextLoadsOff,
      rules: PENDING.nextLoadsInstead(now, where, floor, "800", reach, eased, false, true),
      rulesOther: PENDING.nextLoadsInstead(now, where, floor, "800", reach, eased, true, true),
      look: PENDING.lookBooks(now, true, lane, "10.00", "800", "10.00", "+10,000", false, "1 d 23 h", true, true),
      lookSkip: PENDING.lookBooks(now, true, lane, "10.00", "800", "10.00", "+10,000", true, null, true, true),
      lookNext: PENDING.lookBooks(now, false, lane, "10.00", "800", "10.00", "+10,000", false, "1 d 23 h", true, false),
      homeRunJob: PENDING.homeRunInstead(null, PENDING.homeRunJob(a, false, far, 3, "1,234", "1,234"), 14, true, { bids: null, run: PENDING.homeRunJob(null, false, far, 3, "1,234", "1,234") }),
      homeRunJobFirst: PENDING.homeRunInstead(null, PENDING.homeRunJob(a, true, far, 1, "1,234", "1,234"), 14, true, { bids: null, run: PENDING.homeRunJob(null, true, far, 1, "1,234", "1,234") }),
      homeRunNoBid: PENDING.homeRunInstead(null, PENDING.homeRunNoBid(now, false, far, "1,234", "1,234"), 14),
      homeRunIfNone: PENDING.homeRunInstead(PENDING.homeRunBids(now, 12, "+10,000"), PENDING.homeRunIfNone(false, far, "1,234", "1,234"), 14, true, { bids: PENDING.homeRunBids(now, 12, null), run: PENDING.homeRunIfNone(false, far, "1,234", "1,234") }),
      notFree: PENDING.insteadNotFree(12, far, far, rules),
      notFreeLook: PENDING.insteadNotFree(12, far, far, rules, look),
      notFreeUsual: PENDING.insteadNotFreeUsual(far, far, 12, far, rules),
      notFreeUsualLook: PENDING.insteadNotFreeUsual(far, far, 12, far, rules, look),
      homeOnDelivery: PENDING.insteadHomeOnDelivery(14, far),
      homeOnArrival: PENDING.insteadHomeOnArrival(14, far),
      homeRunEnds: PENDING.insteadHomeRunEnds(14),
      daysOffClock: PENDING.insteadDaysOffClock(PENDING.daysOffClock(14, far, far, 14), rules),
      daysOff: PENDING.insteadDaysOff(14, rules),
      skip: PENDING.insteadSkip(now, rules),
      noBidIdle: PENDING.insteadNoBid(now, rules, "idle"),
      noBidJob: PENDING.insteadNoBid(now, rules, "job"),
      otherMany: PENDING.insteadOtherBids(now, 12, 11, top, rules, "job", skip),
      otherOne: PENDING.insteadOtherBids(now, 1, 1, top, rules, "job", skip),
      otherNone: PENDING.insteadOtherBids(now, 12, 0, null, rules, "job", skip),
      otherNoCard: PENDING.insteadOtherBids(now, 12, 11, top, rules, "job", skip, false),
      alsoMany: PENDING.insteadAlsoBids(now, 12, 11, top, "job", skip),
      alsoOne: PENDING.insteadAlsoBids(now, 1, 1, top, "job", skip),
      alsoZero: PENDING.insteadAlsoBids(now, 0, 0, null, "job", skip),
    };
    for (const [k, s] of Object.entries(forms)) {
      expect({ k, n: s.length }).toEqual({ k, n: Math.min(s.length, SIX) });
      expect({ k, lines: lines44(s) }).toEqual({ k, lines: Math.min(lines44(s), 6) });
      noEmDash(s);
    }
    // The limits went first where they ran the line over.
    expect(forms.daysOff).toBe("Leave it and your dispatcher won't bid for this truck while its driver is on days off (14 days left). After that, it bids again.");
    expect(forms.skip).toBe(`If you leave it, your dispatcher won't bid for this truck at ${now} as things stand.`);
    expect(forms.rules).toBe(`Leave it, and your dispatcher bids at ${now} on loads within its rules.`);
    // The caution shortened to what is needed to be true, the dispatch team's in it.
    expect(forms.otherNone).toBe(`Leave it and your dispatcher bids at ${now} on 12 other loads, not this one. It might skip this truck. It'll win one at most, maybe none.`);
  });

  it("the QA's nine lines now read five; short rules stay where they fit", () => {
    const rules = "loads that end anywhere, at break-even +60% or better, up to 600 mi empty";
    const qa = PENDING.insteadOtherBids("Sun 18:00", 4, 4, { lane: "Brownsville, TX → Colorado Springs, CO", rate: "about 4.83", profit: "+1,680" }, rules, "job");
    expect(qa).toBe("Leave it and your dispatcher bids at Sun 18:00 on 4 other loads, not this one. The best one makes about +1,680 (Brownsville, TX → Colorado Springs, CO at about 4.83/mi). It'll win one at most, maybe none.");
    expect(lines44(qa)).toBe(5);
    // The same with no lane named fits with its limits and the long caution.
    const bare = PENDING.insteadOtherBids("Sun 18:00", 4, 0, null, "loads that end anywhere", "job");
    expect(bare).toBe("Leave it and your dispatcher bids at Sun 18:00 on 4 other loads, not this one. It takes loads that end anywhere. It'll win one at most, maybe none: bids can lose, and other carriers can book loads first. If none wins, the truck sits once it's empty.");
    expect(PENDING.insteadDaysOff(2, rules)).toBe(`Leave it and your dispatcher won't bid for this truck while its driver is on days off (2 days left). After that, it bids again on ${rules}.`);
    expect(PENDING.insteadNoBid("Fri 18:00", rules, "job")).toBe(`If you leave it, your dispatcher has no load to bid on at Fri 18:00 as things stand, so the truck might sit once it's empty. It bids on ${rules}.`);
  });
});

describe("P22 item 2: a truck on a job not yet planned, with Book now first and an order to book", () => {
  it("the words: from the first look, every 2 h, at the floor plus the order's margin, the rounds from the first; off, as before", () => {
    const look = { first: "Thu 14:00", every: 2, margin: null };
    const s = PENDING.insteadNotFreeUsual("Fri 00:55", null, 12, "Thu 18:00", "loads that end anywhere", look);
    expect(s).toBe("It's usually free about Fri 00:55. Leave it and, as things stand, your dispatcher checks every 2 h from Thu 14:00 for a load to book whose Book now pays your floor, and bids for more at rounds from Thu 18:00. It might get none.");
    const latest = PENDING.insteadNotFreeUsual("Wed 08:30", "Wed 10:53", 12, "Wed 06:00", "x", { first: "Tue 22:00", every: 2, margin: "5%" });
    expect(latest).toBe("It's usually free about Wed 08:30, but its next load must still work from Wed 10:53. Leave it and from Tue 22:00 it checks every 2 h to book a load whose Book now pays your floor plus 5%, and bids for more at rounds from Wed 06:00. It might get none.");
    expect(PENDING.insteadNotFree(12, "Wed 08:30", "Wed 06:00", "x", { first: "Tue 22:00", every: 2, margin: null })).toBe(
      "The truck is free about Wed 08:30, often sooner. Leave it and, as things stand, your dispatcher checks every 2 h from Tue 22:00 for a load to book whose Book now pays your floor, and bids for more at rounds from Wed 06:00. It might get none.",
    );
    for (const x of [s, latest]) expect(lines44(x)).toBeLessThanOrEqual(6);
    // No look: the words as before.
    expect(PENDING.insteadNotFreeUsual("Fri 00:55", null, 12, "Thu 18:00", "loads that end anywhere")).toBe("It's usually free about Fri 00:55. Leave it and your dispatcher bids from 12 h before that (first at Thu 18:00 for now) on loads that end anywhere. It might win none.");
  });

  it("from a test world: the first look and round on the engine's grid; stepped to the booking, the look's own line leads and the log agrees", async () => {
    const { g, c, truck } = await sitting(7_223);
    const w = g.w;
    clearBoard(g);
    const lanes = w.net.lanes.filter((y) => y.origin === truck.hub && y.dest !== truck.hub);
    const far = lanes.reduce((x, y) => (hubMiles(w, truck.hub, y.dest) > hubMiles(w, truck.hub, x.dest) ? y : x));
    const job = loadAt(g, truck, truck.hub, { bookNow: 3, ceiling: 4 }, lanes.indexOf(far));
    expect(g.act({ type: "book_load", truckId: truck.id, loadId: job.id }).ok).toBe(true);
    // A load at the job's end that pays: the look books it once the truck is planned.
    const next = loadAt(g, truck, job.dest, { bookNow: 12, ceiling: 13 });
    await withGame(g, async () => {
      expect(dispatcherWouldBid(w, c, truck)?.skip).toBe("notFree");
      const two = freeTimesOf(w, truck)!;
      const from = two.usualT - w.cfg.windows!.planAheadHoursHuman * 60;
      const step = w.cfg.bookNow.autoEveryHours * 60;
      const firstLook = Math.ceil(from / step) * step;
      let r = w.round + 1;
      while (roundT(w, r) < from) r++;
      const line = insteadLine(w, c, truck);
      expect(line).toMatch(new RegExp(`[Ff]rom ${whenAt(w, firstLook)}`));
      expect(line).toContain(` from ${whenAt(w, roundT(w, r))}. It might get none.`);
      expect(line).toMatch(/pays your floor/);
      expect(lines44(line)).toBeLessThanOrEqual(6);
      // Off: no look in the words.
      const cfg = w.cfg;
      w.cfg = { ...cfg, dispatcher: { ...cfg.dispatcher, limits: { ...cfg.dispatcher.limits, bookNowFirst: { enabled: false } } } } as typeof cfg;
      expect(insteadLine(w, c, truck)).toMatch(/Leave it and (your dispatcher bids from|bids start) \d+ h before (the usual time|that) \((first at )?\w{3} (\w{3} \d+ )?\d\d:\d\d for now\) on loads that end /);
      w.cfg = cfg;
      // Step to the planning window: once planned, the look's own answer leads the line (P21), and the log books it.
      let named: { loadId: number; lookT: number; line: string } | null = null;
      for (let i = 0; i < 24 * 8 && truck.nextLoadId === undefined; i++) {
        g.stepHour();
        if (named || truck.nextLoadId !== undefined) continue;
        const b = wouldBookOf(w, c, truck);
        if (!b) continue;
        const said = insteadLine(w, c, truck);
        expect(said).toBe(lookLine(w, c, truck)!);
        named = { loadId: b.loadId, lookT: b.lookT, line: said };
      }
      expect(named).not.toBeNull();
      // The look books the load it named (the board refills as the world steps, so it may be another than ours), at the
      // minute it named, no sooner than the first look the not-yet-planned line gave.
      expect(truck.nextLoadId).toBe(named!.loadId);
      const booked = dispatchLogOf(w, c.id).filter((e): e is Extract<DispatchLogEntry, { kind: "book" }> => e.kind === "book" && e.truckId === truck.id && e.loadId === named!.loadId);
      expect(booked.length).toBe(1);
      expect(booked[0]!.t).toBe(named!.lookT);
      expect(booked[0]!.t).toBeGreaterThanOrEqual(firstLook);
      const got = w.loads.get(named!.loadId)!;
      expect(named!.line).toContain(`${placeWithState(w, got.originPlace)} → ${placeWithState(w, got.destPlace)} at Book now, ${got.clearedRate.toFixed(2)}/mi`);
      void next;
    });
  }, 180_000);
});

describe("P22 item 3: the week's lease minimum reads one way", () => {
  it("a minimum of 318.4999... and 307.48 paid: 319, 308 paid and 11 unpaid in every place", async () => {
    expect(minimumWhole(318.49999999999994, 307.48)).toEqual({ min: 319, paid: 308, unpaid: 11 });
    expect(minimumWhole(318.49999999999994, 1e9)).toEqual({ min: 319, paid: 319, unpaid: 0 });
    expect(minimumWhole(318.49999999999994, 0)).toEqual({ min: 319, paid: 0, unpaid: 319 });
    // The close takes the minimum less the shares, in the ledger's cents: 11.02.
    expect(ledgerFd(318.49999999999994 - 307.48)).toBe(11.02);
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    await withGame(g, () => {
      const r = weekRent(w, truck)!;
      expect(r.minimumFd).toBeCloseTo(318.5, 6);
      expect(r.minimumFd).toBeLessThan(318.5);
      truck.leaseShareWeekFd = 307.48;
      // The truck card and the sat card.
      expect(leaseLine(w, truck)).toContain("this week's minimum 308 of 319 paid");
      expect(satRentLine(w, truck)).toContain("This week's lease minimum: 308 of 319 paid");
      // Money's week.
      expect(leaseWeekPaid(w, c)).toEqual({ minFd: 319, paidFd: 308, all: false });
      // Today at the close.
      const today = leaseMinimumLine(w, { truckId: truck.id, companyId: c.id, minimumFd: r.minimumFd, paidFd: 307.48, takenFd: r.minimumFd - 307.48 });
      expect(today).toContain("was 319. The lessor's share of your loads paid 308, and 11 came out of cash");
      // The Home time rows' unpaid, and a load sheet's credit.
      expect(homeMinimumDue(w, truck, w.t + 14 * D)).toContain("11");
      expect(homeMinimumDue(w, truck, w.t + 14 * D)).not.toContain("12");
      const l = loadAt(g, truck, truck.hub, { bookNow: 3, ceiling: 4 });
      expect(creditWhole(w, truck, l)).toBe(11);
      // The pay card: a share that paid the whole minimum gives it as 319.
      const line = { load: 1_600, detention: 0, detentionAt: { pickupH: 0, deliveryH: 0 }, fuel: 300, tolls: 0, driver: 400, upkeep: 100, lessor: 400, settlement: 0, held: 0, draw: 0, yours: 400, rent: r.minimumFd } as PayLine;
      expect(wholeLine(line).rent).toBe(319);
      expect(PENDING.payLessorNote(fdFull(wholeLine(line).rent!))).toContain("The other 319 paid this week's lease minimum.");
    });
    expect(src("sitsui.ts")).not.toContain("Math.round(r.paidFd)");
  }, 120_000);
});

describe("P22 item 4: the log's words", () => {
  it("the dropped bids are counted, not lined; only the lost ones have lines", () => {
    expect(PENDING.didRoundAccount(5, 1)).toBe(" (7 bids this round: this one won, 5 were dropped when it did, and 1 lost to another carrier and has its own line)");
    expect(PENDING.didRoundAccount(0, 2)).toBe(" (3 bids this round: this one won, and 2 lost to other carriers and have their own lines)");
    // P15's fold: a bid dropped by the win gets no line of its own.
    expect(src("limitsui.ts")).toContain("if (alsoRan(e)) continue;");
  });

  it("a lost bid whose ask was raised to its Book now says the Book now set it", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    const l = loadAt(g, truck, truck.hub, {});
    const base = { kind: "bid", t: w.t, round: w.round, truckId: truck.id, loadId: l.id, order: 0, rate: 3.65, breakEven: 3, netFd: 0, dhMi: 31, fromPlace: l.originPlace, toPlace: l.destPlace, atFloor: false, result: "lost", lostTo: { companyId: 1, rate: 3.37, name: "H. Lozano Trucking" }, bookNow: 3.65, floorRate: 3.2 } as unknown as DispatchLogEntry;
    const raised = didLine(w, c, { ...base, raisedToBookNow: true, price: { mode: "clearsNear", pct: 0 } } as DispatchLogEntry)!;
    expect(raised).toContain("(raised to its Book now: it never bids under Book now)");
    expect(raised.endsWith("lost to H. Lozano Trucking at 3.37/mi. Your bid was raised to the load's Book now. This one cleared lower.")).toBe(true);
    expect(raised).not.toContain("usually clear near");
    const near = didLine(w, c, { ...base, price: { mode: "clearsNear", pct: 0 } } as DispatchLogEntry)!;
    expect(near.endsWith("Your bid was over your floor, based on what loads like it usually clear near. This one cleared lower.")).toBe(true);
  }, 120_000);
});

describe("P22 item 5: three smaller lines", () => {
  it("Defaults says what Put back does to each tick; six lines", async () => {
    const { g, c } = await sitting();
    const w = g.w;
    const x = defaultsTap(w, c);
    expect(x.ask).toContain("Book now: on, at your floor.");
    expect(x.ask).toContain("Cheap way out, empty run, contracts: off.");
    if (w.cfg.businesses.parking.stopInTown) expect(x.ask).toContain("Stop in a town at night: no change.");
    expect(x.ask).not.toContain("go off");
    expect(lines44(x.ask)).toBeLessThanOrEqual(6);
    noEmDash(x.ask);
    // Off: no order to book in the defaults, so it goes unticked with the rest.
    const cfg = w.cfg;
    w.cfg = { ...cfg, dispatcher: { ...cfg.dispatcher, limits: { ...cfg.dispatcher.limits, bookNowFirst: { enabled: false } } } } as typeof cfg;
    expect(defaultsTap(w, c).ask).toContain("Book now, cheap way out, empty run, contracts: off.");
    w.cfg = cfg;
  }, 120_000);

  it("the idle card with nothing that pays gives the next look for Book now; off, as before", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    await withGame(g, () => {
      const ans = wouldBidOf(w, c, truck);
      expect(ans?.skip ?? null).toBe(null);
      const hh = nextLookHH(w, c, ans);
      expect(hh).toBe(roundHH(w, nextLookT(w, c)));
      const s = PENDING.stuckPaysReach(1, "Miami", "180", "18:00", hh);
      expect(s).toBe(`Truck 1 is idle at Miami. Nothing within your dispatcher's 180 mi pays. The next round is at 18:00. As things stand, your dispatcher has no load to bid on. It checks again at ${hh} for a load it can book at Book now.`);
      expect(lines44(s)).toBeLessThanOrEqual(6);
      expect(PENDING.stuckPaysReach(1, "Miami", "180", null, null)).toBe("Truck 1 is idle at Miami. Nothing within your dispatcher's 180 mi pays.");
      expect(src("logic.tsx")).toContain("const look = nextLookHH(w, c, ans);");
    });
    const { g: g2, c: c2, truck: t2 } = await sitting(undefined, false);
    await withGame(g2, () => expect(nextLookHH(g2.w, c2, wouldBidOf(g2.w, c2, t2))).toBeNull());
  }, 120_000);

  it("turning the dispatcher off says it is off and the rules are kept", () => {
    expect(PENDING.dispatcherOffToast).toBe("Dispatcher off. Your rules are saved for when you turn it back on.");
    const d = src("ui", "panels", "Dispatcher.tsx");
    expect(d.split("to ? DISPATCHER.saved : PENDING.dispatcherOffToast").length).toBe(3);
  });
});

import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { dayOf, dispatcherWouldBid, roundT, freeTimesOf, homeOrderOf, hubMiles, nightPlanOf, placeLegMiles, placeOfHub, type Company, type Load, type StandingOrder, type Truck, type World } from "@lanes/engine";
import type { EconomyConfig } from "@lanes/config";
import { boardRows, type BoardRow } from "../src/board.js";
import { PENDING } from "../src/copy-pending.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { ledgerFd, leaseMinFor } from "../src/ledger.js";
import { bookFirstShown, firstOrders, insteadLine, lookLine, placeWithState, roundHoursWords, switchOnOrders, usualShown, withBookFirst, wouldBookOf } from "../src/limitsui.js";
import { nightFirstShown, oddsWords } from "../src/rolling.js";
import { handBidTap, sitFigure } from "../src/sitsui.js";
import { S } from "../src/state.js";
import { callOffTap } from "../src/ui/panels/Fleet.js";
import { tonightLine } from "../src/ui/panels/Rolling.js";
import { homeMarketLine, whenAt } from "../src/windowsui.js";
import { fdFull, profitSigned } from "../src/format.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P20 of the dispatcher's set (2026-12-12): the page says what the dispatcher does under the next ruleset (Book now
 * first, the night stop, the way home, the planner's free time) and closes the last first-time player's page findings. Each
 * item with its switch on and off where it depends on one; the levers are the live ones the test world starts with, a test
 * turning one off by path.
 */
type Limits = EconomyConfig["dispatcher"]["limits"];
const withLimits = (g: { w: World }, x: Partial<Limits>): void => {
  g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, ...x } } };
};
const bookFirstOff = (g: { w: World }): void => withLimits(g, { bookNowFirst: { enabled: false } } as Partial<Limits>);
type HomeRun = { callOff: boolean; leadNoFarther: boolean; noticeRounds: number; noIdleFuelOnDaysOff: boolean };
const withHomeRun = (g: { w: World }, x: Partial<HomeRun>): void => {
  const lab = g.w.cfg.labor as EconomyConfig["labor"] & { homeRun?: HomeRun };
  g.w.cfg = { ...g.w.cfg, labor: { ...lab, homeRun: { ...(lab.homeRun ?? { callOff: false, leadNoFarther: false, noticeRounds: 0, noIdleFuelOnDaysOff: false }), ...x } } as EconomyConfig["labor"] };
};
const here = dirname(fileURLToPath(import.meta.url));
const src = (...p: string[]): string => readFileSync(join(here, "..", "src", ...p), "utf8");
/** Lines at a phone's width: 44 characters, words wrapped whole. */
const lines44 = (s: string): number => {
  let n = 1;
  let cur = 0;
  for (const word of s.split(" ")) {
    const add = cur === 0 ? word.length : cur + 1 + word.length;
    if (add > 44 && cur > 0) {
      n++;
      cur = word.length;
    } else cur = add;
  }
  return n;
};
const noEmDash = (s: string): void => expect(s).not.toContain("—");

async function game(seed = 7_201): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P20 Freight", "oo", "LAX")!;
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
    S.delivered = null;
    if (!hadWindow) delete g0.window;
    if (!hadStore) delete g0.localStorage;
  }
};
/** A sitting truck with the dispatcher on: the first rules at 180 mi, a floor at `floor`, the region anywhere, Book now first's order. */
async function sitting(seed?: number, floor = 0): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const x = await game(seed);
  x.c.firstHandBidDay = 0;
  const keep = PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "floor" && o.kind !== "region" && o.kind !== "bookNow").map((o) => (o.kind === "bid" ? { ...o, maxDeadheadMi: 180 } : o));
  const orders: StandingOrder[] = [...keep, { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 180 }, { kind: "floor", breakEvenPlusPct: floor }, { kind: "region", radiusMi: null }];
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
const rowOf = (g: TestGame, c: Company, truck: Truck, l: Load): BoardRow => boardRows(g.w, c, truck, { dest: "any", maxDh: 5_000, query: "" }).find((r) => r.l.id === l.id)!;

describe("P20 item 1: with Book now first, the first rules carry the order to book at Book now over the floor", () => {
  it("firstOrders, the switch-on sheet and Defaults carry it after the bid order, at 0 and the bid's miles; an order the owner has is kept; off, as before", async () => {
    const { g, c } = await game();
    const w = g.w;
    expect(bookFirstShown(w)).toBe(true);
    const first = firstOrders(w);
    const bid = first.find((o): o is Extract<StandingOrder, { kind: "bid" }> => o.kind === "bid")!;
    const books = first.filter((o) => o.kind === "bookNow");
    expect(books).toEqual([{ kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: bid.maxDeadheadMi }]);
    expect(first.findIndex((o) => o.kind === "bookNow")).toBe(first.indexOf(bid) + 1);
    // The engine takes the first rules as they are.
    expect(g.act({ type: "set_standing_orders", orders: first }).ok).toBe(true);
    // An order the owner has is never doubled or overwritten.
    const own: StandingOrder = { kind: "bookNow", breakEvenPlusPct: 0.05, maxDeadheadMi: 120 };
    const withOwn = withBookFirst(w, [...PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "bookNow"), own]);
    expect(withOwn.filter((o) => o.kind === "bookNow")).toEqual([own]);
    const x = { regionMi: null, margin: 0, cheapOut: false };
    const sheet = switchOnOrders([own], x, null, 180, true);
    expect(sheet.filter((o) => o.kind === "bookNow")).toEqual([own]);
    const fresh = switchOnOrders([], x, null, 180, true);
    expect(fresh.filter((o) => o.kind === "bookNow")).toEqual([{ kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 180 }]);
    // Julia's offer is not made to a company that has the order (ui/OrderOffers.tsx).
    expect(src("ui", "OrderOffers.tsx")).toContain('has("bookNow")');
    void c;
    // Off: the first rules as before.
    bookFirstOff(g);
    expect(bookFirstShown(w)).toBe(false);
    expect(firstOrders(w).filter((o) => o.kind === "bookNow").length).toBe(PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind === "bookNow").length);
    expect(switchOnOrders([], x, null, 180, bookFirstShown(w)).some((o) => o.kind === "bookNow")).toBe(PLAYER_DISPATCHER_ORDERS.some((o) => o.kind === "bookNow"));
  }, 120_000);
});

describe("P20 item 2: the sheet and More rules say what the order does", () => {
  it("the round hours from the config, the margin over the floor, six lines at most", async () => {
    const { g } = await game();
    const rounds = roundHoursWords(g.w);
    expect(rounds).toBe(g.w.cfg.time.boardRoundHours.map((h) => `${String(h).padStart(2, "0")}:00`).join(" and "));
    for (const s of [PENDING.bookFirstOn(g.w.cfg.bookNow.autoEveryHours, rounds, g.w.cfg.bookNow.desperation.idleHours), PENDING.bookFirstOff(rounds), PENDING.limitsBookFirst(2, null, 24), PENDING.limitsBookFirst(2, "5%", 24)]) {
      expect(lines44(s)).toBeLessThanOrEqual(6);
      noEmDash(s);
    }
    // Page batch P23, item 5: the floor the look reads is the truck's then, eased while it has no load (bookNow.desperation.idleHours).
    expect(PENDING.bookFirstOn(2, "06:00 and 18:00", 24)).toBe(
      "Every 2 h, and at 06:00 and 18:00 before the bids, your dispatcher books the best load in reach whose Book now is at least its floor at the time plus this margin. With no load, the floor eases all the way by 24 h. It never bids under Book now.",
    );
    const form = src("ui", "panels", "Dispatcher.tsx");
    expect(form).toContain("bookFirst ? PENDING.bookFirstLabel : DISPATCHER.bookNow");
    // Page batch P24, item 2: and the look after the round from its switch.
    expect(form).toContain("PENDING.bookFirstOn(w.cfg.bookNow.autoEveryHours, roundHoursWords(w), w.cfg.bookNow.desperation.idleHours, w.cfg.dispatcher.limits.lookAfterRound?.enabled === true)");
    expect(src("ui", "LimitsUI.tsx")).toContain("bookFirstShown(w) ? <p class=\"muted small limitsbookfirst\">");
  }, 120_000);
});

describe("P20 item 3: the Leave-it line reads the look before the round", () => {
  it("a load whose Book now clears the floor: the look books it, said with its own figures; off, no look line", async () => {
    for (const off of [false, true]) {
      const { g, c, truck } = await sitting(7_203);
      if (off) bookFirstOff(g);
      clearBoard(g);
      const l = loadAt(g, truck, truck.hub, { bookNow: 0, ceiling: 30 });
      const be = rowOf(g, c, truck, l).be;
      l.bookNow = Math.round(be * 1.6 * 100) / 100;
      l.ceiling = Math.round(be * 2 * 100) / 100;
      l.spotShipperRate = l.shipperRate = l.ceiling * 1.2;
      await withGame(g, () => {
        const b = wouldBookOf(g.w, c, truck);
        if (off) {
          expect(b).toBeNull();
          expect(lookLine(g.w, c, truck)).toBeNull();
          return;
        }
        expect(b).not.toBeNull();
        expect(b!.loadId).toBe(l.id);
        const line = lookLine(g.w, c, truck)!;
        expect(line.startsWith(`Leave it: at ${whenAt(g.w, b!.lookT)}`)).toBe(true);
        expect(line).toContain(`your dispatcher books ${g.w.net.places[l.originPlace]!.name}`);
        expect(line).toContain(`about ${profitSigned(b!.profitFd)} if no one books it first.`);
        // The idle card says the look first too, without "Leave it".
        expect(sitFigure(g.w, truck)).toBe(lookLine(g.w, c, truck, false));
        expect(lines44(line)).toBeLessThanOrEqual(6);
      });
    }
  }, 120_000);
  it("the five cases' words: the look's load or another, Book now under the floor, past the reach, ready past tomorrow, a pickup closing before the round", () => {
    const strings: string[] = [
      PENDING.nextLookBooksThis("Fri 08:00"),
      PENDING.nextLookBooksOther("Fri 08:00", "Rancho Cucamonga, CA → Albuquerque, NM"),
      PENDING.nextBidsFirst("2.80", "Fri 18:00", "+412", { rate: "2.10", floor: "2.35" }, false, false),
      PENDING.nextBidsFirst("2.80", "Fri 18:00", "+412", null, true, false),
      PENDING.nextWontEmpty("212", "180", "+412"),
      PENDING.nextCardNotReady("Sun 06:00", true, 1, true),
      PENDING.wontClosesFirst("Fri 14:00", "18:00", "2.35"),
      PENDING.wontClosesFirst("Fri 14:00", "18:00", null),
      PENDING.wontCantMakeFirst("pickup", "Sat 09:00", "3 h", "Sat 05:00", "1 h", "Sat 06:00"),
    ];
    // The truck card's look line at its longest: a long lane, a wait or the team's skip.
    for (const skip of [false, true])
      strings.push(PENDING.lookBooks("Fri 08:00", true, "Rancho Cucamonga, CA → Albuquerque, NM", "2.80", "12", "2.35", "+1,412", skip, "1 d 19 h"));
    for (const s of strings) {
      expect(lines44(s)).toBeLessThanOrEqual(6);
      noEmDash(s);
    }
    expect(PENDING.nextBidsFirst("2.80", "Fri 18:00", "+412", { rate: "2.10", floor: "2.35" }, false, false)).toContain("under your floor of 2.35 for this load, so your dispatcher won't book it");
    expect(PENDING.nextBidsFirst("2.80", "Fri 18:00", "+412", null, true, false)).toContain("That's the load's Book now, and it never bids under that.");
    // "Book now makes N more" is said only where Book now first does not bind (limitsui.ts nextBidLine).
    expect(src("limitsui.ts")).toContain("if (b.first) {");
  });
});

describe("P20 item 4: the log gives Book now and the floor", () => {
  it("a booking at Book now and a bid's Book now, in the log's words", () => {
    const book = PENDING.didBookAtBookNow("Fri 08:00", 1, "Rancho Cucamonga, CA → Albuquerque, NM", "2.80", "+412", "2.35");
    expect(book).toBe("Fri 08:00 · Truck 1 booked Rancho Cucamonga, CA → Albuquerque, NM at its Book now, 2.80/mi: profit about +412 FD, clearing your floor of 2.35");
    expect(PENDING.didBidBookNow("2.10", "2.35", true, false, false)).toBe(" (its Book now 2.10 was under your floor of 2.35)");
    expect(PENDING.didBidBookNow("2.10", "2.35", false, true, false)).toBe(" (raised to its Book now: it never bids under Book now)");
    expect(PENDING.didBidBookNow("2.10", "2.35", false, false, true)).toBe(" (over its Book now 2.10)");
    expect(PENDING.didBidBookNow("2.10", "2.35", false, false, false)).toBe("");
  });
});

describe("P20 item 5: the free time, the usual and the latest", () => {
  it("with planFromUsual the usual time as about, the latest where an hour or more later, and when the dispatcher starts; off, the latest only", async () => {
    const { g, c } = await game();
    expect(usualShown(g.w, c)).toBe(g.w.cfg.windows?.planFromUsual === true);
    expect(usualShown(g.w, c)).toBe(true);
    const on = PENDING.insteadNotFreeUsual("Mon 06:00", "Mon 09:00", 12, "Sun 18:00", "loads that end anywhere, at break-even or better, up to 180 mi empty");
    // Page batch P23, item 5: the late time the dispatcher plans for, not a time the truck cannot pass.
    expect(on).toBe("It's usually free about Mon 06:00, but its next load must still work from Mon 09:00. Leave it and bids start 12 h before the usual time (Sun 18:00 for now) on loads that end anywhere, at break-even or better, up to 180 mi empty. It might win none.");
    expect(PENDING.insteadNotFreeUsual("Mon 06:00", null, 12, "Sun 18:00", "x")).not.toContain("its next load must still work from");
    expect(lines44(on)).toBeLessThanOrEqual(6);
    expect(PENDING.freeCountsUsual("Mon 06:00", "Sun 20:00")).toBe("The truck is usually free about Mon 06:00, later than its Sun 20:00 ETA. That counts the dock time and any wait for the receiver's hours or appointment.");
    expect(PENDING.didNoBid("Fri 06:00", 1, "No load", true, { at: "Mon 09:00", latest: true })).toBe("Fri 06:00 · Truck 1: no bid for its next load, which must still work from Mon 09:00. No load.");
    expect(PENDING.didNoBid("Fri 06:00", 1, "No load", true, { at: "Mon 09:00", latest: false })).toBe("Fri 06:00 · Truck 1: no bid for its next load, free about Mon 09:00. No load.");
    expect(PENDING.didNoBid("Fri 06:00", 1, "No load", true)).toBe("Fri 06:00 · Truck 1: no bid for its next load. No load.");
    // Off: the latest only, as before.
    g.w.cfg = { ...g.w.cfg, windows: { ...g.w.cfg.windows!, planFromUsual: false } as NonNullable<EconomyConfig["windows"]> };
    expect(usualShown(g.w, c)).toBe(false);
    const lim = src("limitsui.ts");
    expect(lim).toContain("const two = usualShown(w, c) ? freeTimesOf(w, t) : null;");
    expect(lim).toContain("return PENDING.insteadNotFree(hours, whenAt(w, free.run.t), whenAt(w, roundT(w, r)), rules);");
  }, 120_000);
});

describe("P20 item 5, from a test world", () => {
  it("a truck on a long job: the line gives the engine's usual and latest free times, and the planner's start from the usual", async () => {
    for (const off of [false, true]) {
      const { g, c, truck } = await sitting(7_205);
      const w = g.w;
      if (off) w.cfg = { ...w.cfg, windows: { ...w.cfg.windows!, planFromUsual: false } as NonNullable<EconomyConfig["windows"]> };
      clearBoard(g);
      const lanes = w.net.lanes.filter((y) => y.origin === truck.hub && y.dest !== truck.hub);
      const far = lanes.reduce((a, b) => (hubMiles(w, truck.hub, b.dest) > hubMiles(w, truck.hub, a.dest) ? b : a));
      const l = loadAt(g, truck, truck.hub, { bookNow: 3, ceiling: 4 }, lanes.indexOf(far));
      expect(g.act({ type: "book_load", truckId: truck.id, loadId: l.id }).ok).toBe(true);
      await withGame(g, () => {
        expect(dispatcherWouldBid(w, c, truck)?.skip).toBe("notFree");
        const line = insteadLine(w, c, truck)!;
        const two = freeTimesOf(w, truck)!;
        expect(two.usualT).toBeLessThanOrEqual(two.latestT);
        if (off) {
          expect(line).not.toContain("usually free");
          expect(line).toContain(whenAt(w, two.latestT));
          return;
        }
        expect(line.startsWith(`It's usually free about ${whenAt(w, two.usualT)}`)).toBe(true);
        if (two.latestT - two.usualT >= 60) expect(line).toContain(`its next load must still work from ${whenAt(w, two.latestT)}.`);
        const hours = w.cfg.windows!.planAheadHoursHuman;
        // The first round named is the first at or after the usual time less the hours (windows.ts dispatchPlan).
        const from = two.usualT - hours * 60;
        let r = w.round + 1;
        while (roundT(w, r) < from) r++;
        // Page batch P22, item 2: with Book now first and the order to book, the looks book for it from the first look at or
        // after that time on the looks' grid, and the rounds bid from the first round; without the order, the words as before.
        const step = w.cfg.bookNow.autoEveryHours * 60;
        const first = whenAt(w, Math.ceil(from / step) * step);
        expect([`Leave it and, as things stand, your dispatcher checks every ${step / 60} h from ${first} for`, `Leave it and your dispatcher checks every ${step / 60} h from ${first} for`, `Leave it and from ${first} it checks every ${step / 60} h to book`].some((x) => line.includes(x)), line).toBe(true);
        expect(line).toContain(` from ${whenAt(w, roundT(w, r))}. It might get none.`);
        c.orders = c.orders.filter((o) => o.kind !== "bookNow");
        const before = two.latestT - two.usualT >= 60 ? "the usual time" : "that";
        expect(insteadLine(w, c, truck)).toMatch(new RegExp(`Leave it and (your dispatcher bids from|bids start) ${hours} h before ${before} \\((first at )?${whenAt(w, roundT(w, r))} for now\\) on loads that end `));
      });
    }
  }, 120_000);
});

describe("P20 item 6: a load ready later, named in six lines", () => {
  it("the ready time and the wait there; six lines at most in the longest case, on and off", () => {
    for (const first of [false, true])
      for (const ahead of [0, 1])
        for (const [profit, more, book, wait] of [["+1,240", 0, true, "9 h"], ["−40", 2, false, null], ["+1,240", 2, true, "1 d 3 h"]] as const) {
          const s = PENDING.sitNothingLaterNamed("dry van", "180", "18:00", "Rancho Cucamonga, CA", "Albuquerque, NM", "12", "Tue 06:00", profit, more, book, ahead, wait, first);
          expect(lines44(s)).toBeLessThanOrEqual(6);
          noEmDash(s);
        }
    expect(PENDING.sitNothingLaterNamed("dry van", "180", "18:00", "A", "B", "12", "Tue 06:00", "+470", 0, true, 1, "9 h", false)).toBe(
      "Nothing within 180 mi to bid on at 18:00. A → B, 12 mi away, is ready Tue 06:00: profit +470. Book it to hold it (a wait of about 9 h), or leave it and your dispatcher bids on it from the day before.",
    );
    expect(PENDING.sitNothingLaterNamed("dry van", "180", "18:00", "A", "B", "12", "Tue 06:00", "+470", 0, true, 1, null, true)).toContain("your dispatcher tries for it from the day before.");
  });
});

describe("P20 item 7: the night stop", () => {
  it("the hint with the fine and the odds; the strip from the engine's plan; the ticket card's town; off, the page's working-out", async () => {
    const { g, c, truck } = await game();
    const w = g.w;
    const k = w.cfg.businesses.parking;
    expect(c.nightStop).toBe("town");
    expect(nightFirstShown(w)).toBe(true);
    expect(oddsWords(0.33)).toBe("about one night in three");
    expect(oddsWords(1)).toBe("every night");
    expect(PENDING.nightStopOffHint(fdFull(k.shoulderFineFd), oddsWords(k.patrolOdds))).toBe(`When this is off, a truck with no legal stop in reach sleeps on the shoulder: a ${fdFull(k.shoulderFineFd)} FD ticket if a patrol comes by, ${oddsWords(k.patrolOdds)}.`);
    const near = w.net.places[truck.place]!.name;
    expect(tonightLine(w, truck, c, { kind: "town", place: truck.place, offMi: 12.4 })).toBe(`Tonight's plan is to stay in town at ${near}, 12 mi off the road each way, with no ticket.`);
    expect(tonightLine(w, truck, c, { kind: "town", place: truck.place, offMi: 0 })).toBe(`Tonight's plan is to stay in town at ${near}, with no ticket.`);
    const sh = tonightLine(w, truck, c, { kind: "shoulder", place: truck.place });
    expect(sh).toContain(`the shoulder near ${near}`);
    expect(sh).toContain(`a ${fdFull(k.shoulderFineFd)} FD ticket if a patrol comes by, ${oddsWords(k.patrolOdds)}`);
    expect(lines44(sh)).toBeLessThanOrEqual(6);
    expect(PENDING.needShoulder(1, "250", "Fri 02:00", 2, "500", PENDING.nightStopSwitchName, near)).toBe(
      `Truck 1 got a 250 FD ticket Fri 02:00 for a night on the shoulder near ${near} (2 this month, 500 FD). Turn on "${PENDING.nightStopSwitchName}" here, or on Your dispatcher's card, just under More rules.`,
    );
    // The strip reads the engine's plan (trips.ts nightPlanOf) where nightFirstShown.
    expect(src("rolling.ts")).toContain("const p = nightPlanOf(w, t);");
    expect(nightPlanOf(w, truck)).toBeNull(); // idle: no night planned
    // Off: the page's working-out, as before.
    w.cfg = { ...w.cfg, businesses: { ...w.cfg.businesses, parking: { ...k, townByDefault: false } } };
    expect(nightFirstShown(w)).toBe(false);
  }, 120_000);
});

describe("P20 item 8: the way home", () => {
  it("the days-off row, Call off and its confirm row, the Home line; each with its switch on and off", async () => {
    const { g, c, truck } = await game();
    const w = g.w;
    // The days-off row's close.
    expect(PENDING.afterDaysConfirm("300", 2, 5, null, null, true, true)).toContain("You can call it off until the days off start.");
    expect(PENDING.afterDaysConfirm("300", 2, 5, null, null, true, true)).not.toContain("can't call it off");
    expect(PENDING.afterDaysConfirm("300", 2, 5, null, null, true, false)).toContain("You can't call it off later.");
    expect(src("sitsui.ts")).toContain("t.loadId !== null, homeCallOffOn(w, c)),");
    await withGame(g, () => {
      // Nothing ordered: no Call off.
      expect(callOffTap(w, truck)).toBeNull();
      const d = w.staff[truck.driverId - 1]!;
      d.wantsHome = true;
      const o = homeOrderOf(w, truck)!;
      expect(o.ordered).toBe(true);
      expect(o.canCallOff).toBe(true);
      const x = callOffTap(w, truck)!;
      expect(x.ask).toBe(PENDING.callOffHomeAsk(o.due, false));
      expect(x.ask.startsWith("Call off the days off? The driver stays on the road.")).toBe(true);
      expect(PENDING.callOffHomeAsk(true, true)).toBe(
        "Call off the days off? The driver stays on the road. The truck still heads home as your own empty move, and you can turn it around. The driver has reached your home rule's days out, so it can order the days off again at any round when the truck is idle.", // page batch P21: the home rule named
      );
      // The action the row sends does what it says: the order goes, nothing else.
      expect(g.act({ type: "call_off_home", truckId: truck.id }).ok).toBe(true);
      expect(d.wantsHome).toBe(false);
      expect(callOffTap(w, truck)).toBeNull();
      // Off: no button.
      d.wantsHome = true;
      withHomeRun(g, { callOff: false });
      expect(callOffTap(w, truck)).toBeNull();
      withHomeRun(g, { callOff: true });
      d.wantsHome = false;
      // Home: since when, the days out, the days off, and "No idle fuel while off" only with its switch.
      const today = dayOf(w.t, w.cfg);
      d.homeUntilDay = today + 3;
      d.awayDays = 0;
      const home = homeMarketLine(w, c, truck)!;
      expect(home).toContain("Days out are back to 0.");
      expect(home).not.toMatch(/no idle fuel/i);
      withHomeRun(g, { noIdleFuelOnDaysOff: true });
      // Page batch P24, item 3: only where the engine waives today's idle fuel (labor.ts offAtHomeTrucks): days off begun
      // before today began and no driving today; days off with no minute kept waive nothing.
      expect(homeMarketLine(w, c, truck)!).not.toMatch(/no idle fuel/i);
      d.daysOffFromT = today * w.cfg.time.gameMinutesPerDay - 60;
      d.drivenMinToday = 0;
      expect(homeMarketLine(w, c, truck)!).toContain("No idle fuel today: it's a full day off.");
      expect(lines44(homeMarketLine(w, c, truck)!)).toBeLessThanOrEqual(6);
      withHomeRun(g, { noIdleFuelOnDaysOff: false, callOff: false });
      expect(homeMarketLine(w, c, truck)!).not.toContain("days out");
    });
    // The lead days: the engine's own test (standingOrders.ts homeTakes) in place of homeward.
    const sits = src("sitsui.ts");
    expect(sits).toContain("if (home && !homeTakes(w, c, home, t.hub, l)) continue;");
    expect(sits).not.toContain("homeward(w, c, t, l)");
    expect(PENDING.sitHomeOnly("dry van", "150", true)).toContain("only loads that end no farther from home than this truck");
    expect(PENDING.sitHomeOnly("dry van", "150", false)).toContain("only loads toward home");
    // The run-home buttons stay on an idle truck away from home whenever the driver is due.
    expect(src("ui", "panels", "Fleet.tsx")).toContain('!(card && t.status === "idle" && !atHomeMarket(w, c, t))');
  }, 120_000);
});

describe("P20 item 9: the reach's words match its hourly figures", () => {
  it("a day's step, added by the hour", () => {
    expect(PENDING.reachNoLoad("188", "180", "growing", "800", null, 24)).toBe("Looking 188 mi out for a load. That's the 180 mi in your dispatcher's rules, plus 180 mi for each day with no load after the first, added by the hour, up to 800 mi.");
    expect(PENDING.reachNoLoad("180", "180", "soon", "800", null, 24)).toContain("it looks 180 mi farther each day, a little every hour, up to 800 mi.");
    expect(PENDING.reachSheet("5 times", true, "800")).toContain("your dispatcher adds this distance again each day, a little every hour, up to 5 times this distance");
    expect(PENDING.wonPastYoursCard("320", "180", null)).toBe("It's 320 mi empty to this pickup, past your 180 mi. Your dispatcher looks farther by the hour after a truck's first day with no load.");
  });
});

describe("P20 item 10: four smaller findings", () => {
  it("one lease minimum figure, the ledger's; the confirm rows; the fuel tax's timing", async () => {
    // 318.5 FD a week, as the engine works it out (economics.ts) and as the ledger posts it, in cents.
    const min = 0.005 * 0.35 * (140_000 + 42_000);
    expect(Math.round(ledgerFd(min))).toBe(Math.round(Math.round(min * 100) / 100));
    expect(ledgerFd(318.49999999999994)).toBe(318.5);
    const { g, c, truck } = await game();
    const w = g.w;
    if (truck.lease !== "owned") expect(leaseMinFor(w, truck)).toBe(ledgerFd(leaseMinFor(w, truck)));
    // A hand bid asks first.
    const l = loadAt(g, truck, truck.hub);
    const x = handBidTap(w, l, truck, 2.8, "card");
    expect(x.ask).toBe(PENDING.handBidAsk("2.80", placeWithState(w, l.originPlace), placeWithState(w, l.destPlace), x.ask.match(/clears at (\d\d:00)/)![1]!));
    expect(x.ask).toMatch(/^Bid 2\.80\/mi on .+ → .+\? The round clears at \d\d:00, and you can withdraw your bid until then\. If it wins, the load is booked for the truck\.$/);
    expect(lines44(x.ask)).toBeLessThanOrEqual(6);
    expect(src("ui", "LimitsUI.tsx")).toContain("handBidTap(w, l, t, suggest, \"card\")");
    expect(src("ui", "panels", "Board.tsx")).toContain("handBidTap(w, l, truck,");
    // Turning the dispatcher off asks first.
    expect(PENDING.dispatcherOffAsk).toBe("Turn your dispatcher off? It stops bidding, booking and taking tenders, and your trucks wait for you. Your rules are saved for when you turn it back on.");
    expect(src("ui", "panels", "Dispatcher.tsx")).toContain("key: \"dispatcher:off\"");
    // The fuel tax: billed when the 30-day month closes.
    expect(PENDING.moneyFuelTaxNote("0.50", "Fri Mar 2 00:00", 30)).toBe("You pay 0.50 FD for each gallon you burn. The bill comes when this 30-day month closes: Fri Mar 2 00:00.");
    // Julia's Next inside another card is not filled like the card's OK.
    expect(src("ui", "Walkthrough.tsx")).toContain("primary={!only}");
    void c;
  }, 120_000);
});

describe("P20 item 11: the guide", () => {
  it("Book now first with the round hours and the hours between looks, the night stop, days off and the free time; off, as before", async () => {
    const { g } = await game();
    const html = guidePages(g.w.cfg).map((p) => p.html).join("\n");
    expect(html).toContain(PENDING.bookFirstLabel);
    expect(html).toContain(`every ${g.w.cfg.bookNow.autoEveryHours} hours`);
    expect(html).toContain(roundHoursWords(g.w));
    expect(html).toContain("usual");
    for (const s of [PENDING.guideBookFirst(2, "06:00 and 18:00", 24), ...PENDING.guideRounds("06:00 and 18:00", 2, 12, 1), PENDING.guideNightTown("250", "about one night in three"), ...PENDING.guideHomeRun("150", true, true, true)]) {
      expect(s).not.toMatch(/cheat|fraud/i);
      expect(lines44(s.replace(/<\/?b>/g, ""))).toBeLessThanOrEqual(6);
      noEmDash(s);
    }
    expect(PENDING.guideRounds("06:00 and 18:00", null, null, 0)).toEqual(["<b>When it works.</b> The bids clear at 06:00 and 18:00."]);
    bookFirstOff(g);
    const off = guidePages(g.w.cfg).map((p) => p.html).join("\n");
    expect(off).not.toContain(PENDING.bookFirstLabel);
    expect(off).not.toMatch(/(looks|checks)( for loads)? every/);
  }, 120_000);
});

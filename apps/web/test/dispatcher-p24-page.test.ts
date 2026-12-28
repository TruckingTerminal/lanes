import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { applyLevers } from "@lanes/config";
import {
  autoBook,
  dayOf,
  dispatchLogOf,
  placeLegMiles,
  placeOfHub,
  roundT,
  whySits,
  type Company,
  type DispatchLogEntry,
  type Load,
  type NoBidEntry,
  type StandingOrder,
  type Truck,
  type World,
} from "@lanes/engine";
import { noteActApplied } from "../src/actsapplied.js";
import { ceilingShown, rateShown } from "../src/board.js";
import { PENDING, fitsSix, lines44 } from "../src/copy-pending.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { didLine, insteadLine, lookAfterShown, lookLine, nextBidLine, nextLookLine, nextMarkLine, nextThree, noBidLine, waitShown, wontWords, wouldBidOf, wouldBookOf } from "../src/limitsui.js";
import { payingInReach, sitFigure } from "../src/sitsui.js";
import { S } from "../src/state.js";
import { homeMarketLine } from "../src/windowsui.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P24 (2026-12-12): the words for engine part 7. A load ready on a later day clears the truck's floor plus the
 * wait for it (dispatcher.limits.readyWaitFloor), and the page says the wait wherever it gives that floor; the look for Book
 * now also runs once a round's new loads are posted (dispatcher.limits.lookAfterRound), and no Leave-it line says the truck
 * sits past the round; and no idle fuel on a whole day off (labor.homeRun.noIdleFuelOnDaysOff).
 */
const here = dirname(fileURLToPath(import.meta.url));
const src = (...p: string[]): string => readFileSync(join(here, "..", "src", ...p), "utf8");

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

/** A reading with every kept reading dropped first. */
const afresh = <T,>(f: () => T): T => {
  noteActApplied();
  return f();
};

/** The world's config with these levers moved (a fresh object, so every reading kept for the config reads afresh). */
const lever = (w: World, levers: Record<string, unknown>): void => {
  w.cfg = applyLevers(w.cfg, levers);
};

/** The company's rules: a bid order at 180 mi, the order to book at the floor, the floor at `pct` over break-even, the region anywhere. */
function rules(pct: number): StandingOrder[] {
  const keep = PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "floor" && o.kind !== "region" && o.kind !== "bookNow" && o.kind !== "bid");
  return [
    ...keep,
    { kind: "bid", maxDeadheadMi: 180, price: { mode: "breakEvenPlus", pct: 0.05 } },
    { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 180 },
    { kind: "floor", breakEvenPlusPct: pct },
    { kind: "region", radiusMi: null },
  ];
}

/** A person's company at LAX with the rules above, the clock two hours after the round in hand, the board cleared. */
async function sitting(seed: number, pct = 0.3): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P24 Freight", "oo", "LAX")!;
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  c.firstHandBidDay = 0;
  expect(g.act({ type: "set_standing_orders", orders: rules(pct) }).ok).toBe(true);
  const w = g.w;
  w.t = roundT(w, w.round) + 2 * 60;
  truck.idleSinceT = w.t - 2 * 60;
  delete truck.sitSinceT;
  for (const [id, l] of w.loads) if (l.status === "open") w.loads.delete(id);
  // No other carrier books a load first.
  for (const o of w.companies) if (o.id !== c.id) o.orders = [];
  return { g, c, truck };
}

/** A load out of the truck's town on its `nth` lane. */
function loadAt(g: TestGame, truck: Truck, x: Partial<Load> = {}, nth = 0): Load {
  const w = g.w;
  const lane = w.net.lanes.filter((y) => y.origin === truck.hub && y.dest !== truck.hub)[nth]!;
  const from = truck.place;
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

/**
 * Ready at 20:00 on the day after the next round's day: a later day than the round reads from, inside the day
 * dispatcher.limits.readyAheadDays adds, so the round and the look read it with the wait for it.
 */
function readyLater(w: World): Partial<Load> {
  const day = dayOf(roundT(w, w.round + 1), w.cfg) + 1;
  const readyT = day * w.cfg.time.gameMinutesPerDay + 20 * 60;
  return { readyT, latestPickupT: readyT + w.cfg.time.gameMinutesPerDay, latestDeliveryT: readyT + 5 * w.cfg.time.gameMinutesPerDay };
}

/** The round's bid for the load, as the engine answers it. */
const bidOn = (w: World, c: Company, t: Truck, l: Load) => wouldBidOf(w, c, t)?.bids.find((b) => b.loadId === l.id);

/** A truck's Next load card for the load. */
const cardOf = (w: World, c: Company, t: Truck, l: Load) => nextThree(w, c, t).find((x) => x.row.l.id === l.id);

// --- Item 1: a load ready on a later day: the wait said wherever its floor is ----------------------------------------------

describe("P24 item 1: a load ready on a later day clears the floor plus the wait, and the page says the wait", () => {
  it("the wait's words: to the cent, at least 0.01, none at 0; after a floor, with or without where", () => {
    expect(waitShown(undefined)).toBeNull();
    expect(waitShown(0)).toBeNull();
    expect(waitShown(0.004)).toBe("0.01");
    expect(waitShown(0.354)).toBe("0.35");
    expect(PENDING.nextWontBook("2.20", "2.10", "0.35")).toBe("Your dispatcher won't book it at 2.20 a mile; it needs 2.45: your floor of 2.10 and 0.35 for the wait at the pickup.");
    expect(PENDING.nextWontBook("2.20", "2.10")).toBe("Your dispatcher won't book it at 2.20 a mile, under your floor of 2.10 for this load.");
    expect(PENDING.wontFloorMost("2.30", "2.10", null, "0.35")).toBe("it pays at most 2.30 a mile; it needs 2.45: your floor of 2.10 and 0.35 for the wait at the pickup");
    expect(PENDING.didNoBidFloorAt("A → B", "2.30", "2.10", true)).toBe("Closest to your floor: A → B pays at most 2.30/mi. That's over your floor of 2.10/mi, but not once the wait at the pickup is added");
    expect(PENDING.didNoBidFloorAt("A → B", "2.00", "2.10")).toBe("Closest to your floor: A → B pays at most 2.00/mi, under your floor of 2.10/mi");
  });

  it("the look books a load ready on a later day: its line, the card's line and the log's entry give the floor and the wait; switch off, no wait", async () => {
    const { g, c, truck } = await sitting(24_101);
    const w = g.w;
    await withGame(g, () => {
      const L = loadAt(g, truck, readyLater(w));
      const b = afresh(() => wouldBookOf(w, c, truck))!;
      expect(b.loadId).toBe(L.id);
      expect(b.readyWaitPerMile!).toBeGreaterThan(0);
      expect(b.bookNow).toBeGreaterThanOrEqual(b.floorRate + b.readyWaitPerMile!);
      const wait = waitShown(b.readyWaitPerMile)!;
      const line = lookLine(w, c, truck)!;
      expect(line).toContain(`(your ${rateShown(L, b.floorRate)} floor and ${wait} for the wait`);
      expect(fitsSix(line)).toBe(true);
      expect(sitFigure(w, truck)).toBe(lookLine(w, c, truck, false));
      // The Leave-it line is the look's.
      const x = cardOf(w, c, truck, L);
      expect(insteadLine(w, c, truck, x ?? null)).toBe(line);
      // The look: booked, and the log's line gives the floor and the wait it cleared.
      w.t = b.lookT;
      autoBook(w);
      expect(truck.loadId === L.id || truck.nextLoadId === L.id).toBe(true);
      const e = dispatchLogOf(w, c.id).find((y) => y.kind === "book" && y.loadId === L.id)!;
      expect(e.kind === "book" && e.readyWaitPerMile! > 0).toBe(true);
      if (e.kind === "book") expect(didLine(w, c, e)).toContain(`(your floor of ${e.floorRate!.toFixed(2)} and ${waitShown(e.readyWaitPerMile)} for the wait at the pickup)`);
    });
    // The switch off: the same load, no wait in the answer or the line.
    const off = await sitting(24_101);
    await withGame(off.g, () => {
      lever(off.g.w, { "dispatcher.limits.readyWaitFloor.enabled": false });
      loadAt(off.g, off.truck, readyLater(off.g.w));
      const b = afresh(() => wouldBookOf(off.g.w, off.c, off.truck))!;
      expect(b.readyWaitPerMile).toBeUndefined();
      expect(lookLine(off.g.w, off.c, off.truck)).not.toContain("for the wait");
    });
  }, 120_000);

  it("a load whose ceiling is over the floor and under the floor plus the wait: the card's mark, the idle card and the count say the wait, never under the floor alone; switch off, it is bid on", async () => {
    const { g, c, truck } = await sitting(24_102);
    const w = g.w;
    await withGame(g, () => {
      const L = loadAt(g, truck, readyLater(w));
      // The bid's floor and the wait, from the answer while the load pays well.
      const bid = afresh(() => bidOn(w, c, truck, L))!;
      expect(bid.readyWaitPerMile!).toBeGreaterThan(0);
      const F = bid.floor;
      const W = bid.readyWaitPerMile!;
      L.ceiling = F + W / 2;
      L.bookNow = F + W / 4;
      const ans = afresh(() => wouldBidOf(w, c, truck))!;
      expect(ans.bids.some((x) => x.loadId === L.id)).toBe(false);
      const why = ans.wont.get(L.id)!;
      expect(why.kind).toBe("floor");
      if (why.kind !== "floor") return;
      expect(why.mostRate).toBeGreaterThan(why.floorRate);
      expect(why.readyWaitPerMile!).toBeGreaterThan(0);
      const plus = ` and ${waitShown(why.readyWaitPerMile)} for the wait at the pickup`;
      expect(wontWords(w, why)).toBe(PENDING.wontFloorMost(ceilingShown(why.mostRate), why.floorRate.toFixed(2), null, waitShown(why.readyWaitPerMile)));
      expect(wontWords(w, why)).toContain(plus);
      // The Next load card's mark.
      const x = cardOf(w, c, truck, L)!;
      expect(x.mark?.kind).toBe("floor");
      const mark = nextMarkLine(w, c, x.mark!, truck, x);
      expect(mark).toContain(`: your floor of ${why.floorRate.toFixed(2)}`);
      expect(mark).toContain(plus);
      expect(mark).not.toContain("under your floor");
      // No look books it: Book now is under the floor plus the wait.
      expect(wouldBookOf(w, c, truck)).toBeNull();
      // The idle card: the floor cleared, the wait not.
      const sits = whySits(w, truck);
      expect(sits.load?.id).toBe(L.id);
      expect(sits.limit).toBe("margin");
      const fig = sitFigure(w, truck)!;
      expect(fig).toContain(`${waitShown(sits.readyWaitPerMile)}/mi more for the wait at the pickup`);
      expect(fig).not.toContain("not enough for your floor");
      // The count of loads that pay it: none, as whySits reads them.
      expect(payingInReach(w, c, truck)).toBe(0);
      // Off: the same load is bid on, and nothing says a wait.
      lever(w, { "dispatcher.limits.readyWaitFloor.enabled": false });
      const off = afresh(() => wouldBidOf(w, c, truck))!;
      expect(off.bids.some((b) => b.loadId === L.id)).toBe(true);
      expect(cardOf(w, c, truck, L)!.mark).toBeNull();
      expect(payingInReach(w, c, truck)).toBe(1);
      expect(sitFigure(w, truck) ?? "").not.toContain("for the wait");
    });
  }, 120_000);

  it("a bid on a load whose Book now is over the floor and under the floor plus the wait: the card says the dispatcher won't book it there, with the wait", async () => {
    const { g, c, truck } = await sitting(24_103);
    const w = g.w;
    await withGame(g, () => {
      const L = loadAt(g, truck, readyLater(w));
      const bid0 = afresh(() => bidOn(w, c, truck, L))!;
      const F = bid0.floor;
      const W = bid0.readyWaitPerMile!;
      expect(W).toBeGreaterThan(0);
      L.bookNow = F + W / 2;
      const bid = afresh(() => bidOn(w, c, truck, L))!;
      expect(bid.rate).toBeGreaterThanOrEqual(bid.floor + bid.readyWaitPerMile! - 1e-9);
      expect(wouldBookOf(w, c, truck)).toBeNull();
      const x = cardOf(w, c, truck, L)!;
      expect(x.bid?.wait).toBeCloseTo(bid.readyWaitPerMile!, 9);
      const line = nextBidLine(w, x)!;
      expect(line).toContain(`Book now pays ${L.bookNow.toFixed(2)} a mile; it needs ${(Math.round((Number(rateShown(L, bid.floor)) + Number(waitShown(bid.readyWaitPerMile))) * 100) / 100).toFixed(2)}: your floor of ${rateShown(L, bid.floor)} and ${waitShown(bid.readyWaitPerMile)} for the wait at the pickup. Your dispatcher won't book it.`);
      // Book now over the floor plus the wait: the look books it, and the card says so.
      L.bookNow = F + W * 1.5;
      const b = afresh(() => wouldBookOf(w, c, truck))!;
      expect(b.loadId).toBe(L.id);
      expect(nextLookLine(w, c, truck, cardOf(w, c, truck, L)!)).toContain("Leave it and your dispatcher books it at its Book now at");
    });
  }, 120_000);

  it("the log's lines: a bid's Book now under the floor plus the wait, a booking clearing both, and the no-bid and passed lines held by the wait (their entries keep no figure for it)", async () => {
    const { g, c, truck } = await sitting(24_104);
    const w = g.w;
    await withGame(g, () => {
      const lane = { fromPlace: truck.place, toPlace: truck.place };
      const base = { t: w.t, round: w.round, truckId: truck.id, loadId: 1, netFd: 300, profitFd: 300, ...lane };
      const bid = { ...base, kind: "bid", order: 0, atFloor: false, result: "pending", rate: 2.6, bookNow: 2.3, floorRate: 2.1, readyWaitPerMile: 0.35 } as unknown as DispatchLogEntry;
      expect(didLine(w, c, bid)).toContain("(its Book now 2.30 was under the 2.45 it needed: your floor of 2.10 and 0.35 for the wait at the pickup)");
      // Without the wait, 2.30 is over the floor: nothing said of it.
      const plain = { ...base, kind: "bid", order: 0, atFloor: false, result: "pending", rate: 2.6, bookNow: 2.3, floorRate: 2.1 } as unknown as DispatchLogEntry;
      expect(didLine(w, c, plain)).not.toContain("under your floor");
      const book = { ...base, kind: "book", via: "bookNow", rate: 2.5, bookNow: 2.5, floorRate: 2.1, readyWaitPerMile: 0.35 } as unknown as DispatchLogEntry;
      expect(didLine(w, c, book)).toContain("clearing the 2.45 it needs (your floor of 2.10 and 0.35 for the wait at the pickup)");
      const passed = { ...base, kind: "passed", limit: "floor", rate: 2.2, floorRate: 2.1 } as unknown as DispatchLogEntry;
      expect(didLine(w, c, passed)).toContain("it would have bid 2.20 a mile, under your floor of 2.10 plus the wait at the pickup");
      const under = { ...base, kind: "passed", limit: "floor", rate: 2.0, floorRate: 2.1 } as unknown as DispatchLogEntry;
      expect(didLine(w, c, under)).toMatch(/under your floor of 2\.10$/);
      const noBid = { ...base, kind: "noBid", cause: "floor", loads: 1, n: 1, mostRate: 2.3, floorRate: 2.1 } as unknown as NoBidEntry;
      expect(noBidLine(w, c, noBid)).toContain("pays at most 2.30/mi. That's over your floor of 2.10/mi, but not once the wait at the pickup is added");
      const noBidUnder = { ...base, kind: "noBid", cause: "floor", loads: 1, n: 1, mostRate: 2.0, floorRate: 2.1 } as unknown as NoBidEntry;
      expect(noBidLine(w, c, noBidUnder)).not.toContain("wait");
    });
  }, 120_000);

  it("the places that read the wait", () => {
    const lim = src("limitsui.ts");
    const sits = src("sitsui.ts");
    expect(lim).toContain("waitShown(b.readyWaitPerMile));");
    expect(lim).toContain("if (b.readyWaitPerMile !== undefined && b.readyWaitPerMile > 0) out.wait = b.readyWaitPerMile;");
    expect(lim).toContain("if (why.readyWaitPerMile !== undefined && why.readyWaitPerMile > 0) m.wait = why.readyWaitPerMile;");
    expect(lim).toContain("PENDING.wontFloorMost(ceilingShown(why.mostRate), why.floorRate.toFixed(2), null, waitShown(why.readyWaitPerMile))");
    expect(lim).toContain("e.bookNow < e.floorRate + (e.readyWaitPerMile ?? 0) - 0.005");
    expect(sits).toContain("const wait = waitShown(why.readyWaitPerMile);");
    expect(sits).toContain("if (l.ceiling >= truckFloor(v.w, c, v.t, l, cardBreakEvenAt(w, t, l, team, fuel)) + wait) n++;");
  });
});

// --- Item 2: the look after the round ------------------------------------------------------------------------------------

describe("P24 item 2: the look for Book now runs again once the round's new loads post", () => {
  it("the guide and the hints say it from the switch, within six lines; off, the words as before", async () => {
    const g = await TestGame.create(undefined, undefined, 24_201, GAME_RUN);
    const cfg = g.w.cfg;
    expect(cfg.dispatcher.limits.lookAfterRound?.enabled).toBe(true);
    const every = cfg.bookNow.autoEveryHours;
    const idle = cfg.bookNow.desperation.idleHours;
    for (const s of [PENDING.guideBookFirst(every, "06:00 and 18:00", idle, true), PENDING.bookFirstOn(every, "06:00 and 18:00", idle, true), PENDING.limitsBookFirst(every, "5%", idle, true)]) {
      expect(s).toContain("once its new loads post");
      expect(s).toContain(`all the way by ${idle} `);
      expect(s).toContain("never bids under");
      expect(fitsSix(s)).toBe(true);
      expect(s).not.toContain("\u2014");
    }
    expect(PENDING.guideRounds("06:00 and 18:00", every, null, 0, true)[0]).toContain(`also checks for loads every ${every} hours, and at each round before the bids and again once its new loads post.`);
    expect(PENDING.guideRounds("06:00 and 18:00", every, null, 0)[0]).toContain("and at each round before the bids.");
    expect(PENDING.bookFirstOn(every, "06:00 and 18:00", idle)).toBe(PENDING.bookFirstOn(every, "06:00 and 18:00", idle, false));
    expect(PENDING.bookFirstOn(every, "06:00 and 18:00", idle)).not.toContain("new loads");
    // The callers read the config's switch.
    expect(src("ui", "panels", "Dispatcher.tsx")).toContain("w.cfg.bookNow.desperation.idleHours, w.cfg.dispatcher.limits.lookAfterRound?.enabled === true)");
    expect(src("ui", "LimitsUI.tsx")).toContain("w.cfg.bookNow.desperation.idleHours, w.cfg.dispatcher.limits.lookAfterRound?.enabled === true)");
    expect(src("guide", "operations.ts")).toContain("cfg.dispatcher.limits.lookAfterRound?.enabled === true");
  });

  it("the Leave-it forms' closing words: with the look after the round no truck sits past it; off, as before", () => {
    const after = "then it checks again once new loads post";
    const then = "Then it checks again once new loads post";
    expect(PENDING.insteadNoBid("Mon 18:00", "loads", "idle", true)).toBe(`If you leave it, your dispatcher has no load to bid on at Mon 18:00 as things stand; ${after}. It bids on loads.`);
    expect(PENDING.insteadNoBid("Mon 18:00", "loads", "job", true)).toContain(`; ${after}.`);
    expect(PENDING.insteadNoBid("Mon 18:00", "loads", "idle")).toContain(", so the truck might sit.");
    expect(PENDING.insteadNoBid("Mon 18:00", "loads", "runs", true)).not.toContain(after);
    expect(PENDING.insteadAlsoBids("Mon 18:00", 0, 0, null, "idle", null, true)).toBe(`It's the only load it bids on at Mon 18:00. Another carrier could book it first, or the bid could lose. ${then}.`);
    expect(PENDING.insteadAlsoBids("Mon 18:00", 0, 0, null, "idle", null)).toContain("Either way, the truck sits.");
    const other = PENDING.insteadOtherBids("Mon 18:00", 2, 2, null, "loads", "job", null, true, true);
    expect(other).not.toContain("sits");
    expect(other).toContain(then);
    for (const s of [PENDING.insteadNoBid("Mon 18:00", "loads", "idle", true), PENDING.insteadAlsoBids("Mon 18:00", 0, 0, null, "idle", null, true), other]) expect(fitsSix(s)).toBe(true);
  });

  it("an idle truck's card: the round's only bid, then the look after it; with nothing to bid on, the same; switch off, the truck sits", async () => {
    const { g, c, truck } = await sitting(24_202);
    const w = g.w;
    await withGame(g, () => {
      // A load ready today the round bids on, its Book now under the floor so no look books it before the round.
      const A = loadAt(g, truck, {});
      const bid0 = afresh(() => bidOn(w, c, truck, A))!;
      A.bookNow = bid0.floor * 0.95;
      expect(afresh(() => wouldBookOf(w, c, truck))).toBeNull();
      expect(lookAfterShown(w, c)).toBe(true);
      const x = cardOf(w, c, truck, A)!;
      expect(x.bid).not.toBeNull();
      const line = insteadLine(w, c, truck, x);
      expect(line).not.toContain("sits");
      expect(fitsSix(line)).toBe(true);
      expect(line).toContain("Then it checks again once new loads post.");
      // Off: the long caution says the truck sits.
      lever(w, { "dispatcher.limits.lookAfterRound.enabled": false });
      expect(afresh(() => insteadLine(w, c, truck, cardOf(w, c, truck, A)!))).toContain("Either way, the truck sits.");
      lever(w, { "dispatcher.limits.lookAfterRound.enabled": true });
      noteActApplied();
      // Nothing to bid on: the load's ceiling under the floor too.
      A.ceiling = bid0.floor * 0.97;
      const y = afresh(() => cardOf(w, c, truck, A))!;
      expect(y.mark?.kind).toBe("floor");
      const none = insteadLine(w, c, truck, y);
      expect(none).toContain("has no load to bid on at");
      expect(none).toContain("then it checks again once new loads post.");
      expect(none).not.toContain("might sit");
      // Off: the truck sits, as before.
      lever(w, { "dispatcher.limits.lookAfterRound.enabled": false });
      noteActApplied();
      expect(lookAfterShown(w, c)).toBe(false);
      expect(insteadLine(w, c, truck, cardOf(w, c, truck, A)!)).toContain(", so the truck might sit.");
      // Without an order to book there is no look at all.
      lever(w, { "dispatcher.limits.lookAfterRound.enabled": true });
      expect(g.act({ type: "set_standing_orders", orders: c.orders.filter((o) => o.kind !== "bookNow") }).ok).toBe(true);
      expect(lookAfterShown(w, c)).toBe(false);
    });
  }, 120_000);
});

// --- Item 3: days off and idle fuel ------------------------------------------------------------------------------------

describe("P24 item 3: no idle fuel on a whole day off", () => {
  it("the guide's sentence says a whole day off, one that begins with the driver already off", () => {
    const s = PENDING.guideHomeRun("60", true, false, true).join(" ");
    expect(s).toContain("A truck at home doesn't burn any idle fuel on a full day off, which is a day that starts with its driver already off.");
    expect(PENDING.guideHomeRun("60", true, false, false).join(" ")).not.toContain("idle fuel");
  });

  it("the truck card's line says it only where the engine waives today's idle fuel (labor.ts offAtHomeTrucks)", async () => {
    const g = await TestGame.create(undefined, undefined, 24_301, GAME_RUN);
    const c = g.join("Page P24 Home", "oo", "LAX")!;
    const truck = g.w.trucksByCompany.get(c.id)![0]!;
    const w = g.w;
    lever(w, { "labor.homeRun.noIdleFuelOnDaysOff": true });
    await withGame(g, () => {
      const day = dayOf(w.t, w.cfg);
      const start = day * w.cfg.time.gameMinutesPerDay;
      w.t = start + 10 * 60;
      const d = w.staff[truck.driverId - 1]!;
      d.homeUntilDay = day + 2;
      d.drivenMinToday = 0;
      truck.status = "idle";
      truck.idleSinceT = start - 60;
      // Days off begun before today began: today is a whole day off.
      d.daysOffFromT = start - 60;
      expect(homeMarketLine(w, c, truck)).toContain("No idle fuel today: it's a full day off.");
      // Ordered today: today is not waived.
      d.daysOffFromT = w.t - 60;
      expect(homeMarketLine(w, c, truck) ?? "").not.toContain("idle fuel");
      // No minute kept (days off set while the switch was off): no day is waived.
      delete d.daysOffFromT;
      expect(homeMarketLine(w, c, truck) ?? "").not.toContain("idle fuel");
      // The switch off: never.
      d.daysOffFromT = start - 60;
      lever(w, { "labor.homeRun.noIdleFuelOnDaysOff": false });
      expect(homeMarketLine(w, c, truck) ?? "").not.toContain("idle fuel");
    });
    expect(src("windowsui.ts")).toContain("offAtHomeTrucks(w, today)?.has(t.id) === true");
    expect(lines44(PENDING.homeSince("Ana is", "Burbank, CA", "Los Angeles", "Mon 06:00", false, "3 days off, from Mon 00:00 to Thu 00:00", true))).toBeLessThanOrEqual(6);
  }, 120_000);
});

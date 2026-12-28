import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { bookNowFirstOn, dayOf, desperationParts, freeOf, readyAheadDaysOf, roundT, handReachMi, homeMiles, placeEndsInRegion, placeLegMiles, placeOfHub, reachLimit, whySits, type Company, type Load, type StandingOrder, type Truck } from "@lanes/engine";
import type { EconomyConfig } from "@lanes/config";
import { boardRows } from "../src/board.js";
import { PENDING } from "../src/copy-pending.js";
import { fdFull, hoursLabel, profitSigned, TRAILER_NAME } from "../src/format.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { easedYours, insteadLine, nextMark, placeWithState, readyWait, wouldBidOf } from "../src/limitsui.js";
import { cardRoundHH, laterNamed, sitFigure } from "../src/sitsui.js";
import { S } from "../src/state.js";
import { whenAt } from "../src/windowsui.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P4b of the dispatcher's set, after engine part 6: (1) the home region read on towns (region.ts), (2) the
 * eased floor's cause from the engine's parts (standingOrders.ts desperationParts), (3) the idle card's reason when the
 * loads in reach are ready on a later day (truckSits.ts WhySits.later). Each with the levers a test needs set in the test.
 */
type Limits = EconomyConfig["dispatcher"]["limits"];
const withLimits = (g: TestGame, x: Partial<Limits>): void => {
  g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, ...x } } };
};
const ON: Partial<Limits> = { enabled: true, repositionPays: true, reach: { enabled: true, perDay: 1, capMult: 2 } };
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");

/** A company at Los Angeles with the limits on, its floor at `pct` over break-even and its region at `regionMi`. */
async function sitting(pct: number, regionMi: number | null): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, 4_343, GAME_RUN);
  const c = g.join("Page P4b Freight", "oo", "LAX")!;
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  withLimits(g, ON);
  c.firstHandBidDay = 0;
  const keep = PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "floor" && o.kind !== "region");
  const orders: StandingOrder[] = [...keep, { kind: "floor", breakEvenPlusPct: pct }, { kind: "region", radiusMi: regionMi }];
  expect(g.act({ type: "set_standing_orders", orders }).ok).toBe(true);
  return { g, c, truck };
}
const withGame = <T,>(g: TestGame, run: () => T): T => {
  S.game = g as never;
  try {
    return run();
  } finally {
    S.game = null;
  }
};

describe("P4b item 1: the home region on towns, as the dispatcher judges it", () => {
  it("the Next load card's region mark is the engine's town rule from where the truck is free, its miles the delivery town's", async () => {
    const { g, c, truck } = await sitting(0, 300);
    const w = g.w;
    const free = freeOf(w, truck);
    const fromHub = w.net.places[free.place]?.market ?? truck.hub;
    let inside = 0;
    let outside = 0;
    // Page batch P6, B1: where the engine's answer reads the load, the mark is its first refusal (a region mark only for its
    // region reason); elsewhere the page's own town rule, as before.
    const ans = wouldBidOf(w, c, truck)!;
    for (const row of boardRows(w, c, truck, { dest: "any", maxDh: handReachMi(w, c, truck), query: "" })) {
      const m = nextMark(w, c, truck, row, fromHub, free.place);
      const out = !placeEndsInRegion(w, c, free.place, row.l.destPlace);
      const eng = ans.skip === null ? ans.wont.get(row.l.id) : undefined;
      const read = eng !== undefined || ans.bids.some((b) => b.loadId === row.l.id);
      expect(m?.kind === "region").toBe(read ? eng?.kind === "region" : out);
      if (m?.kind === "region") expect(out).toBe(true);
      if (m?.kind === "region") {
        expect(m.mi).toBe(homeMiles(w, c, row.l.destPlace));
        expect(m.radiusMi).toBe(300);
        outside++;
      } else inside++;
    }
    expect(inside).toBeGreaterThan(0);
    expect(outside).toBeGreaterThan(0);
  }, 120_000);

  it("no region read on the page goes through the hubs: the town functions in limitsui.ts and sitsui.ts", () => {
    const lim = src("limitsui.ts");
    const sits = src("sitsui.ts");
    for (const s of [lim, sits]) {
      expect(s).not.toMatch(/\bendsInRegion(At)?\(/);
      expect(s).not.toMatch(/\bhubMiles\(/);
    }
    expect(lim).toContain("placeEndsInRegion(w, c, fromPlace, row.l.destPlace)");
    expect(lim).toContain("homeMiles(w, c, row.l.destPlace)");
    expect(lim).toContain("homeMiles(w, c, free.place) > radius");
    expect(sits).toContain("placeEndsInRegionAt(w, c, t.place, l.destPlace, x)");
    expect(sits).toContain("fdFull(homeMiles(w, c, l.destPlace))");
  });
});

describe("P4b item 2: the eased floor says what eased it", () => {
  it("the larger part: hours without a load, or the driver's days from home; halved at home; with no part, the pick alone", async () => {
    const { g, c, truck } = await sitting(0.1, null);
    const w = g.w;
    const d = w.staff[truck.driverId - 1]!;
    // Twelve hours with no load, at home.
    truck.idleSinceT = w.t - 12 * 60;
    d.awayDays = 0;
    let p = desperationParts(w, c, truck);
    expect(p.idle.hours).toBeCloseTo(12, 6);
    expect(p.atHome).toBe(true);
    expect(easedYours(w, c, truck, 10)).toBe(`eased from your +10%: no load for ${hoursLabel(p.idle.hours)}, half as much at home`);
    expect(easedYours(w, c, truck, 10)).toBe("eased from your +10%: no load for 12 h, half as much at home");
    // The Leave-it line carries it.
    // Page batch P18, item 1: the floor as the round will read it, the hours with no load counted to the round.
    withGame(g, () => expect(insteadLine(w, c, truck)).toMatch(/\(eased from your \+10%: no load for [^,]+, half as much at home by then\), up to/));
    // The driver 16 days from home, no hours idle, away from home: the days win.
    const far = w.net.hubs.findIndex((_, i) => i !== c.homeHub && placeLegMiles(w, placeOfHub(i), placeOfHub(c.homeHub)) > 1_000);
    truck.idleSinceT = w.t;
    truck.hub = far;
    d.awayDays = 16;
    p = desperationParts(w, c, truck);
    expect(p.away.part).toBeGreaterThan(p.idle.part);
    expect(p.atHome).toBe(false);
    expect(easedYours(w, c, truck, 10)).toBe("eased from your +10%: the driver has been out 16 days");
    // Both parts 0: nothing eases it, so the pick alone (P4's words).
    d.awayDays = 0;
    expect(desperationParts(w, c, truck).value).toBe(0);
    expect(easedYours(w, c, truck, 10)).toBe(PENDING.limitsFloorYours(10));
    // The Next load card's floor mark and the idle card's short reason read the same words.
    // Page batch P23, item 4: through floorYours, which adds that a floor under break-even is so.
    expect(src("limitsui.ts")).toContain("yours: floorYours(w, c, truck, floor, row.be, row.l)");
    expect(src("limitsui.ts")).toContain("if (pick !== null) return easedYours(w, c, t, pick, under);");
    // Page batch P6, A1: the idle card's floor reason no longer gives the floor or its easing (the Leave-it line carries it).
    expect(src("sitsui.ts")).not.toContain("easedYours(w, c, t, yours)");
  }, 120_000);

  it("the drafts", () => {
    expect(PENDING.limitsFloorEased(10, PENDING.easedNoLoad("2 d"), false)).toBe("eased from your +10%: no load for 2 d");
    expect(PENDING.limitsFloorEased(10, PENDING.easedAway("16 days"), true)).toBe("eased from your +10%: the driver has been out 16 days, half as much at home");
  });
});

describe("P4b item 3: nothing ready today, and the loads in reach that are ready later", () => {
  it("whySits' later gives the count and the earliest ready time; without it, the plain line", async () => {
    const { g, c, truck } = await sitting(0, null);
    const w = g.w;
    expect(w.cfg.windows?.enabled).toBe(true);
    for (const [id, l] of w.loads) if (l.status === "open") w.loads.delete(id);
    const day = w.cfg.time.gameMinutesPerDay;
    // Page batch P19, item 2: ready on a day after the next round's and the days dispatcher.limits.readyAheadDays reads ahead.
    const readyT = (dayOf(roundT(w, w.round + 1), w.cfg) + 1 + readyAheadDaysOf(w, c)) * day + 18 * 60;
    const lane = w.net.lanes.find((x) => x.origin === truck.hub && x.dest !== truck.hub)!;
    const from = truck.place;
    const to = placeOfHub(lane.dest);
    const miles = Math.round(placeLegMiles(w, from, to));
    const l: Load = {
      id: w.nextLoadId++, laneId: lane.id, origin: lane.origin, dest: lane.dest, miles, equipment: truck.trailer,
      brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: 30, bookNow: 29,
      postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
      hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
      commodity: 0, originPlace: from, destPlace: to, appointmentT: 1e12, slotT: 0, routeHours: miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
      readyT,
    } as Load;
    w.loads.set(l.id, l);
    const why = whySits(w, truck);
    expect(why.limit).toBe("nothing");
    expect(why.later).toEqual({ count: 1, readyT });
    const trailer = TRAILER_NAME[truck.trailer].toLowerCase();
    const mi = fdFull(reachLimit(w, c, truck)!.currentMi);
    const line = withGame(g, () => sitFigure(w, truck));
    const hh = withGame(g, () => cardRoundHH(w, c, truck));
    // Page batch P9, item 1: the card names the load the count counts (P5, B4 and P7, item 5 gave the count alone).
    const named = withGame(g, () => laterNamed(w, c, truck))!;
    expect(named.row.l.id).toBe(l.id);
    expect(line).toBe(PENDING.sitNothingLaterNamed(trailer, mi, hh, placeWithState(w, from), placeWithState(w, to), fdFull(Math.round(named.row.dh)), whenAt(w, readyT), profitSigned(named.row.profitBook), 0, named.book, readyAheadDaysOf(w, c), readyWait(w, truck, l)?.wait ?? null, bookNowFirstOn(w, c)));
    // The next round still leads (page batch P20, item 6: in the named line's short lead).
    expect(line).toContain(`Nothing within ${mi} mi to bid on at ${hh}. ${placeWithState(w, from)} → `);
    // With no load in reach at all, the plain line.
    w.loads.delete(l.id);
    w.t += 1; // a fresh minute for the page's memo
    expect(whySits(w, truck).later).toBeUndefined();
    expect(withGame(g, () => sitFigure(w, truck))).toBe(PENDING.sitNothing(trailer, fdFull(reachLimit(w, c, truck)!.currentMi)));
  }, 120_000);

  it("the draft, one load and two", () => {
    // Page batch P5, B4.
    // Page batch P7, item 5: the next round leads.
    expect(PENDING.sitNothingLater("dry van", "270", 2, "Sat 18:00", "06:00")).toBe("Right now, there's no dry van load within 270 mi that your dispatcher would bid on at 06:00. 2 loads it would take are ready later, the first Sat 18:00. It bids on each from the day it's ready, and on anything that turns up sooner.");
    expect(PENDING.sitNothingLater("dry van", "270", 1, "Sat 18:00", "06:00")).toBe("Right now, there's no dry van load within 270 mi that your dispatcher would bid on at 06:00. 1 load it would take is ready Sat 18:00. It bids on that one then, and on anything that turns up sooner.");
  });
});

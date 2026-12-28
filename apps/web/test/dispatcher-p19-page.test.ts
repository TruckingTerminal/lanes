import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  dayOf,
  decodeWorld,
  dispatcherWouldBid,
  dispatchLogOf,
  dispatchLogWithNoBids,
  encodeWorld,
  hourOf,
  hubMiles,
  logDispatch,
  logRecord,
  noteStop,
  noteTicket,
  placeLegMiles,
  placeMiles,
  placeOfHub,
  reachLimit,
  roundT,
  townNear,
  whySits,
  type Company,
  type Load,
  type NoBidEntry,
  type StandingOrder,
  type Truck,
  type World,
} from "@lanes/engine";
import type { EconomyConfig } from "@lanes/config";
import { boardRows, type BoardRow } from "../src/board.js";
import { PENDING } from "../src/copy-pending.js";
import { cutExtras, restoreCutExtras, type CutExtras } from "../src/cuts.js";
import { fdFull, hoursLabel } from "../src/format.js";
import { newWorld, PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { defaultEmptyMi, didEarlierLines, didLines, emptyRunWhy, emptyRunWhyLine, homeRunPlan, insteadLine, nextBidLine, nextMarkLine, nextThree, noBidLine, noticeFate, noticeLine, placeWithState, reachAtRound, sheetChoice, switchOnOrders, wonFarLine, wouldBidOf } from "../src/limitsui.js";
import { needs } from "../src/logic.js";
import { holdNeeds, holdWhy, holdWords, shoulderNeedOf } from "../src/rolling.js";
import { laterLoads, sitFigure } from "../src/sitsui.js";
import { S } from "../src/state.js";
import { truckNumber } from "../src/trucknos.js";
import { stopRunsTap } from "../src/ui/LimitsUI.js";
import { whenAt } from "../src/windowsui.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P19 of the dispatcher's set (2026-12-12): the page reads the engine's own answers and record. 1 the round's and
 * the look's readings are the engine's; 2 loads ready later begin after the days the dispatcher reads ahead; 3 the log's
 * lines from the engine's entries; 4 a stopped truck and the night's ticket from the engine's record; 5 the reload test.
 * Levers set in the test where a test turns one, else the live levers the test world starts with.
 */
type Limits = EconomyConfig["dispatcher"]["limits"];
const withLimits = (g: { w: World }, x: Partial<Limits>): void => {
  g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, ...x } } };
};
/** dispatcher.limits.record off by path (on in the live levers). */
const recordOff = (g: { w: World }): void => withLimits(g, { record: { enabled: false } } as Partial<Limits>);
const REACH = { enabled: true, perDay: 1, capMult: 5, capMi: 800 };
const ALL_ON: Partial<Limits> = { enabled: true, repositionPays: true, rentCredit: { enabled: true, share: 1 }, reach: REACH };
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

async function game(seed = 7_191): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P19 Freight", "oo", "LAX")!;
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
async function sitting(seed?: number, floor = 0): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const x = await game(seed);
  withLimits(x.g, ALL_ON);
  x.c.firstHandBidDay = 0;
  const keep = PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "floor" && o.kind !== "region" && o.kind !== "bookNow").map((o) => (o.kind === "bid" ? { ...o, maxDeadheadMi: 180 } : o));
  const orders: StandingOrder[] = [...keep, { kind: "floor", breakEvenPlusPct: floor }, { kind: "region", radiusMi: null }];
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
/** A load the dispatcher bids on at its floor: its ceiling well over the break-even, Book now under it. */
function biddable(g: TestGame, c: Company, truck: Truck, hub: number, nth = 0): Load {
  const l = loadAt(g, truck, hub, { bookNow: 0, ceiling: 30 }, nth);
  const be = rowOf(g, c, truck, l).be;
  l.ceiling = Math.round(be * 1.8 * 100) / 100;
  l.spotShipperRate = l.shipperRate = l.ceiling * 1.2;
  return l;
}
/** Steps to the round after now at `hour` (06 or 18), the board cleared before each hour. */
const toRoundAt = (g: TestGame, hour: number): void => {
  for (let i = 0; i < 48; i++) {
    clearBoard(g);
    g.stepHour();
    if (g.w.t % 60 === 0 && hourOf(g.w.t, g.w.cfg) === hour && (g.w.cfg.time.boardRoundHours as readonly number[]).includes(hour)) return;
  }
  throw new Error("no round");
};
/** Steps to the next round with the board held empty of every load but `keep` and every other company's orders emptied. */
function playToRound(g: TestGame, c: Company, keep: Set<number> = new Set()): number {
  const r0 = g.w.round;
  for (let i = 0; i < 13 && g.w.round === r0; i++) {
    for (const x of g.w.companies) if (x.id !== c.id) x.orders = [];
    for (const [id, l] of g.w.loads) if (l.status === "open" && !keep.has(id)) g.w.loads.delete(id);
    g.stepHour();
  }
  return g.w.t;
}
const hubBetween = (g: TestGame, truck: Truck, lo: number, hi: number): number => {
  const h = g.w.net.hubs.map((_, i) => i).find((x) => {
    const p = placeOfHub(x);
    const road = placeLegMiles(g.w, truck.place, p);
    return road > lo && road < hi && placeMiles(g.w, truck.place, p) < hi && g.w.net.lanes.some((y) => y.origin === x && y.dest !== x);
  });
  if (h === undefined) throw new Error("no hub");
  return h;
};
const idleFor = (g: TestGame, truck: Truck, hours: number): void => {
  expect(truck.status).toBe("idle");
  truck.idleSinceT = g.w.t - hours * 60;
  delete truck.sitSinceT;
};

describe("P19 item 1: the round's reading is the engine's", () => {
  it("roundWorld is gone: the page asks the engine for the round's reading, and gets the round's bids; with the record off, the present's", async () => {
    const lim = src("limitsui.ts");
    expect(lim).not.toContain("roundWorld");
    expect(lim).toContain("const v = answerClocks(w, c, t, at);");
    // dispatcher-p4b-page's source rules still hold.
    for (const f of ["limitsui.ts", "sitsui.ts"]) {
      expect(src(f)).not.toContain("hubMiles(");
      expect(src(f)).not.toContain("endsInRegion(");
    }
    for (const off of [false, true]) {
      const { g, c, truck } = await sitting(7_181, 0.25);
      if (off) recordOff(g);
      clearBoard(g);
      toRoundAt(g, 18);
      clearBoard(g);
      const near = biddable(g, c, truck, truck.hub);
      const far = biddable(g, c, truck, hubBetween(g, truck, 186, 250));
      idleFor(g, truck, 22);
      const now = reachLimit(g.w, c, truck)!;
      expect(now.currentMi).toBeCloseTo(180, 6);
      // The page's answer is the engine's own, whichever reading the engine takes.
      const ans = wouldBidOf(g.w, c, truck)!;
      expect(ans.bids.map((b) => [b.loadId, b.rate])).toEqual(dispatcherWouldBid(g.w, c, truck)!.bids.map((b) => [b.loadId, b.rate]));
      if (!off) {
        // At the round's minute: 34 h with no load, the reach 255, so the far load is bid on.
        expect(reachAtRound(g.w, c, truck)!.currentMi).toBeCloseTo(255, 6);
        expect(ans.bids.map((b) => b.loadId).sort()).toEqual([near.id, far.id].sort());
      } else {
        // The record off: the engine reads the truck's clocks as they stand, and so does the page ("by then" never differs).
        expect(reachAtRound(g.w, c, truck)!.currentMi).toBeCloseTo(180, 6);
        expect(ans.bids.map((b) => b.loadId)).toEqual([near.id]);
        expect(insteadLine(g.w, c, truck, null)).not.toContain("by then");
      }
    }
  }, 120_000);

  it("the run the owner makes now reads the truck's clocks as they stand; the order's run reads the round", () => {
    const sits = src("sitsui.ts");
    expect(sits).toContain("const best = bestRunFor(w, t, undefined, sitsNow(w));");
    expect(sits).toContain("bestRunFor(w, t, mi, sitsNow(w))");
    const ex = src("exits.ts");
    expect(ex).toContain('n = movesFor(w, c, t, "now").count(hub);');
    expect(ex).toContain('when === "now" ? payingMoves(w, c, t, sitsNow(w)) : payingMoves(w, c, t)');
  });
});

describe("P19 item 2: loads ready later begin after the day the dispatcher reads ahead", () => {
  it("a load ready tomorrow is today's for an idle truck; the day after is later; with readyAheadDays 0, both are later", async () => {
    for (const ahead of [1, 0]) {
      const { g, c, truck } = await sitting(7_192);
      withLimits(g, { readyAheadDays: ahead } as Partial<Limits>);
      clearBoard(g);
      // The 06:00 round, so the next round (18:00) is on today's date, the Next load cards' day.
      toRoundAt(g, 6);
      clearBoard(g);
      const day = g.w.cfg.time.gameMinutesPerDay;
      const roundDay = dayOf(roundT(g.w, g.w.round + 1), g.w.cfg);
      const tomorrow = loadAt(g, truck, truck.hub, { readyT: (roundDay + 1) * day + 10 * 60 });
      const after = loadAt(g, truck, truck.hub, { readyT: (roundDay + 2) * day + 10 * 60 }, 1);
      const later = laterLoads(g.w, c, truck)!.map((l) => l.id).sort();
      const why = whySits(g.w, truck);
      if (ahead === 1) {
        expect(later).toEqual([after.id]);
        expect(why.later?.count ?? 0).toBe(1);
      } else {
        expect(later).toEqual([tomorrow.id, after.id].sort());
        expect(why.later?.count).toBe(2);
      }
      // The Next load cards: a ready time only for a load the dispatcher does not read yet.
      const cards = nextThree(g.w, c, truck);
      const card = (l: Load) => cards.find((x) => x.row.l.id === l.id);
      if (card(tomorrow)) expect(card(tomorrow)!.readyT === null).toBe(ahead === 1);
      if (card(after)) expect(card(after)!.readyT).toBe(after.readyT);
    }
    expect(src("sitsui.ts")).toContain("if (day <= at.day + ahead) continue;");
    const notReady = PENDING.nextCardNotReady("Tue 06:00", true, 1);
    expect(notReady).toBe("It's not ready until Tue 06:00, and your dispatcher won't bid on it until the day before.");
    for (const s of [
      notReady,
      PENDING.sitLaterLead("Rancho Cucamonga, CA", "Albuquerque, NM", "Tue 06:00", "18:00", 1),
      PENDING.sitNothingLater("dry van", "180", 1, "Tue 06:00", "18:00", 1),
      PENDING.sitNothingLater("dry van", "180", 3, "Tue 06:00", "18:00", 1),
    ])
      expect(lines44(s)).toBeLessThanOrEqual(6);
    // The named form (page batch P9, item 1) ran past six lines before this batch; the new words add at most one.
    for (const [profit, more, book] of [["+1,240", 0, true], ["−40", 2, false]] as const) {
      const at = (ahead: number) => lines44(PENDING.sitNothingLaterNamed("dry van", "180", "18:00", "Rancho Cucamonga, CA", "Albuquerque, NM", "12", "Tue 06:00", profit, more, book, ahead));
      expect(at(1) - at(0)).toBeLessThanOrEqual(1);
    }
    expect(PENDING.sitNothingLater("dry van", "180", 1, "Tue 06:00", "18:00", 1)).toContain("It bids on that one from the day before, and on anything that turns up sooner.");
    expect(PENDING.sitNothingLater("dry van", "180", 2, "Tue 06:00", "18:00", 1)).toContain("It bids on each from the day before it's ready, and on anything that turns up sooner.");
  }, 120_000);
});

describe("P19 item 3: the log's lines come from the engine's entries", () => {
  it("every round with no bid is its own entry, and a run of them folds into one line, the reach from the oldest round, then the newest's", async () => {
    const { g, c, truck } = await sitting(7_193);
    c.orders = c.orders.filter((o) => o.kind !== "reposition");
    clearBoard(g);
    toRoundAt(g, 18);
    clearBoard(g);
    idleFor(g, truck, 0);
    const first = playToRound(g, c);
    for (let i = 0; i < 3; i++) playToRound(g, c);
    const entries = dispatchLogWithNoBids(g.w, c.id).filter((e): e is NoBidEntry => e.kind === "noBid" && e.truckId === truck.id);
    expect(entries.length).toBeGreaterThanOrEqual(4);
    expect(entries.every((e) => e.reachMi !== undefined)).toBe(true);
    expect(entries.some((e) => e.t >= first)).toBe(true);
    expect(entries.every((e) => e.cause === "nothing")).toBe(true);
    const no = truckNumber(g.w, truck);
    const line = didLines(g.w, c).find((s) => s.includes(`Truck ${no}: no bid`))!;
    const last = entries[entries.length - 1]!;
    const a = Math.round(entries[0]!.reachMi!);
    const b = Math.round(last.reachMi!);
    const why = a === b ? PENDING.didNoBidNothing(fdFull(a)) : PENDING.didNoBidNothingRun(fdFull(a), fdFull(b));
    expect(line).toBe(PENDING.didNoBidRun(whenAt(g.w, entries[0]!.t), whenAt(g.w, last.t), no, entries.length, why));
    expect(lines44(line)).toBeLessThanOrEqual(6);
    // The director's form.
    expect(PENDING.didNoBidRun("Fri 06:00", "Sat 18:00", 1, 4, PENDING.didNoBidNothingRun("180", "288"))).toBe("Fri 06:00 to Sat 18:00 · Truck 1: no bid, 4 rounds. No load it can haul within 180 mi empty, then 288.");
    // A truck planned ahead on a job (Judged.ahead) is said so.
    const e = { ...entries[0]!, ahead: true as const };
    expect(noBidLine(g.w, c, e)).toContain(`Truck ${no}: no bid for its next load. `);
    // The page's own memories of the log are gone.
    const lim = src("limitsui.ts");
    for (const gone of ["noBidsBefore", "noteClauses", "noteHomeRuns", "RUN_WAITED", "NOBIDS_SEEN", "CLAUSES", "HOME_RUNS", "OWN_KEPT", "noBidReachMi"]) expect(lim).not.toContain(gone);
  }, 120_000);

  it("with the record off, the engine keeps the newest no-bid of a run, and the line is that round's", async () => {
    const { g, c, truck } = await sitting(7_193);
    recordOff(g);
    c.orders = c.orders.filter((o) => o.kind !== "reposition");
    clearBoard(g);
    toRoundAt(g, 18);
    clearBoard(g);
    for (let i = 0; i < 3; i++) playToRound(g, c);
    const entries = dispatchLogWithNoBids(g.w, c.id).filter((e): e is NoBidEntry => e.kind === "noBid" && e.truckId === truck.id);
    expect(entries).toHaveLength(1);
    expect(entries[0]!.reachMi).toBeUndefined();
    const no = truckNumber(g.w, truck);
    expect(didLines(g.w, c).find((s) => s.includes(`Truck ${no}: no bid`))).toBe(`${whenAt(g.w, entries[0]!.t)} · Truck ${no}: no bid. No load it can haul in reach.`);
  }, 120_000);

  it("the home rule's run home: its own notice line and log lines, never the empty-run order's, and no Stop empty runs", async () => {
    const { g, c, truck } = await sitting(7_197);
    c.orders = [...c.orders, { kind: "reposition", afterIdleRounds: 2, to: { openLoadsWithinMi: 800 } }];
    clearBoard(g);
    toRoundAt(g, 18);
    clearBoard(g);
    c.homeHub = g.w.net.hubs.map((_, i) => i).find((h) => hubMiles(g.w, truck.hub, h) > 200 && hubMiles(g.w, truck.hub, h) < 380)!;
    g.w.staff[truck.driverId - 1]!.wantsHome = true;
    g.w.cfg = { ...g.w.cfg };
    const posted = playToRound(g, c);
    const n = truck.moveNotice!;
    expect(n.via).toBe("home");
    const hub = placeWithState(g.w, placeOfHub(c.homeHub));
    const fd = fdFull(Math.round(n.cashFd ?? n.costFd!));
    const mi = fdFull(Math.round(n.emptyMi!));
    const days = (c.orders.find((o) => o.kind === "homeTime") as { restDays?: number } | undefined)?.restDays ?? g.w.cfg.fatigue.resetDays;
    const line = noticeLine(g.w, c, truck)!;
    expect(line).toBe(`This truck heads home to ${hub} for ${days} days off. Until ${whenAt(g.w, n.dueT!)}, your dispatcher still takes a load that ends closer to home. With none by then, it runs home empty: ${mi} mi, about ${fd} FD.`);
    expect(lines44(line)).toBeLessThanOrEqual(6);
    // Not the empty-run order's: no fate of the order's, no reason of the order's, no row in Needs you, no Stop empty runs.
    expect(noticeFate(g.w, c, truck)).toBeNull();
    expect(emptyRunWhy(g.w, c, truck)).toBeNull();
    expect(stopRunsTap(g.w, c).ask).toBe(PENDING.stopRunsConfirm(0, null));
    await withGame(g, () => {
      expect(needs().some((x) => x.key === `notice:${truck.id}`)).toBe(false);
    });
    expect(src("ui", "LimitsUI.tsx")).toContain('canStopRuns(w, c) && repositionNotice(w, t)?.via !== "home"');
    const no = truckNumber(g.w, truck);
    const post = `${whenAt(g.w, posted)} · Truck ${no} heads home to ${hub} for days off. Until ${whenAt(g.w, n.dueT!)}, your dispatcher still takes a load that ends closer to home. If it finds none by then, the truck runs home empty: ${mi} mi, about ${fd} FD.`;
    expect(didLines(g.w, c)).toContain(post);
    expect(lines44(post)).toBeLessThanOrEqual(6);
    // The plan the Leave-it line reads is the notice's.
    expect(homeRunPlan(g.w, c, truck)).toMatchObject({ runT: n.dueT, first: true });
    // The next round runs it, logged by the engine with its miles and cash.
    const ran = playToRound(g, c);
    expect(truck.status).toBe("repositioning");
    const e = dispatchLogOf(g.w, c.id).find((x) => x.kind === "reposition" && x.via === "home" && x.t === ran)!;
    expect(e).toBeDefined();
    const lines = didLines(g.w, c);
    if (e.kind !== "reposition") throw new Error("not a run");
    expect(lines).toContain(PENDING.didHomeRun(whenAt(g.w, ran), no, fdFull(Math.round(e.emptyMi!)), fdFull(Math.round((e.cashFd ?? e.costFd)!))));
    expect(lines.some((s) => s.startsWith(`${whenAt(g.w, ran)} · Truck ${no}: no bid`))).toBe(false);
    expect(lines.some((s) => s.includes("ran empty to"))).toBe(false);
    // Withdrawn: its own line.
    expect(PENDING.didHomeRunOff("Thu 18:00", 1, "Columbus, OH", PENDING.noticeCause("held", null))).toMatch(/^Thu 18:00 · Truck 1 won't run home empty to Columbus, OH: .+\.$/);
  }, 120_000);

  it("the empty-run order's rounds with no run: on the round's no-bid line, else their own line, folded like the no-bid lines", async () => {
    const { g, c, truck } = await sitting(7_194);
    const w = g.w;
    const no = truckNumber(w, truck);
    const hub = truck.hub;
    const base = { kind: "noRun" as const, truckId: truck.id, order: 0, why: "atHub" as const, hub };
    logRecord(w, c, { ...base, t: w.t - 24 * 60, round: w.round - 2 });
    logRecord(w, c, { ...base, t: w.t - 12 * 60, round: w.round - 1 });
    const why = PENDING.runWhy("atHub", placeWithState(w, placeOfHub(hub)), null, null, true);
    expect(why).toBe(`the truck was already at ${placeWithState(w, placeOfHub(hub))}`);
    const lines = didLines(w, c);
    expect(lines).toContain(PENDING.didNoRunRun(whenAt(w, w.t - 24 * 60), whenAt(w, w.t - 12 * 60), no, 2, why));
    // Each reason in the past and the present, in at most six lines on a phone.
    for (const k of ["paysHere", "atStarter", "atHub", "noHub", "nothing", "region", "loads", "cash"] as const)
      for (const past of [true, false]) {
        const s = PENDING.runWhy(k, "Rancho Cucamonga, CA", k === "nothing" || k === "loads" ? "800" : null, "a fifth", past);
        expect(lines44(past ? PENDING.didNoRun("Thu 18:00", 12, s) : PENDING.runWhyMiss(s))).toBeLessThanOrEqual(6);
      }
    expect(src("limitsui.ts")).toContain("const x = orderMissAt(w, c, t, m, ahead);");
  }, 120_000);

  it("a won bid past the owner's figure reads from the entry, in the log and on the truck card", async () => {
    const { g, c, truck } = await sitting(7_195);
    const w = g.w;
    const [a, b] = [placeOfHub(1), placeOfHub(2)];
    const base = { kind: "bid", t: w.t, round: w.round, truckId: truck.id, order: 0, atFloor: false, result: "won", rate: 2.5, breakEven: 2, netFd: 100, profitFd: 100, fromPlace: a, toPlace: b, loadId: 9_190_001, dhMi: 320, ownerMi: 180, noLoadHours: 40, reachMi: 360, price: { mode: "clearsNear", pct: 0.1 } } as const;
    expect(PENDING.didPastYours("180", hoursLabel(40))).toBe(" (past your 180 mi, after 1 d 16 h with no load)");
    const keep = { status: truck.status, loadId: truck.loadId };
    logDispatch(w, c, base as never);
    const said = didLines(w, c)[0]!;
    expect(said).toContain(", 320 mi empty (past your 180 mi, after 1 d 16 h with no load): won");
    expect(lines44(said)).toBeLessThanOrEqual(6);
    truck.status = "toPickup";
    truck.loadId = base.loadId;
    expect(wonFarLine(w, c, truck)).toBe("It's 320 mi empty to this pickup, past your 180 mi. Your dispatcher looks farther by the hour after a truck's first day with no load, and this one had gone 1 d 16 h without one.");
    expect(lines44(wonFarLine(w, c, truck)!)).toBeLessThanOrEqual(6);
    Object.assign(truck, keep);
  }, 120_000);
});

describe("P19 item 4: a stopped truck and the night's ticket, from the engine's record", () => {
  it("each cause says what happened, where, and when the truck is expected to move; with the record off, the hours left", async () => {
    const { g, truck } = await game(7_196);
    const w = g.w;
    truck.breakdownMin = 5 * 60;
    const town = placeWithState(w, townNear(w, truck));
    const since = whenAt(w, w.t);
    const end = whenAt(w, w.t + 5 * 60);
    const words: Record<string, [string, string]> = {
      breakdown: [`broken down near ${town}, moves about ${end}`, `It broke down near ${town} at ${since}. The tow and repair should be done about ${end}.`],
      weather: [`held by weather near ${town}, moves about ${end}`, `Weather has held it near ${town} since ${since}. The pass should open about ${end}.`],
      inspection: [`driver out of service near ${town}, moves about ${end}`, `An inspection near ${town} at ${since} put the driver out of service for being over hours. The truck moves again about ${end}.`],
      outOfService: [`out of service near ${town}, moves about ${end}`, `An inspection near ${town} at ${since} put the truck out of service. Its defects should be repaired about ${end}.`],
      police: [`stopped for the police report near ${town}, moves about ${end}`, `It stopped near ${town} at ${since} for the police report on the stolen load. It moves again about ${end}.`],
    };
    for (const [cause, [card, why]] of Object.entries(words)) {
      noteStop(w, truck, cause as "breakdown", townNear);
      // noteStop counts the end over the stop minutes now: the same five hours each time.
      expect(holdWords(w, truck)).toBe(card);
      expect(holdWhy(w, truck)).toBe(why);
      expect(lines44(why)).toBeLessThanOrEqual(6);
      expect(holdNeeds(w, truck)).toBe(cause !== "weather" && cause !== "police");
      // The record keeps the stop as it began.
      expect(w.dispatchLog?.record?.[truck.companyId]?.some((x) => x.kind === "stop" && x.cause === cause)).toBe(true);
    }
    // The record off: no cause kept, so the hours left, as before.
    delete truck.stop;
    recordOff(g);
    noteStop(w, truck, "breakdown", townNear);
    expect(truck.stop).toBeUndefined();
    expect(holdWords(w, truck)).toBe("stopped, about 5 h");
    expect(holdWhy(w, truck)).toBe("It's stopped. It can move again in about 5 h.");
    expect(holdNeeds(w, truck)).toBe(true);
    expect(src("main.tsx")).not.toContain("noteHold");
    expect(src("rolling.ts")).not.toContain("HOLDS");
  }, 120_000);

  it("Needs you's ticket card reads the engine's tickets; with the record off there are none to read", async () => {
    for (const off of [false, true]) {
      const { g, c, truck } = await game(7_197);
      if (off) recordOff(g);
      const b = g.w.cfg.businesses;
      g.w.cfg = { ...g.w.cfg, businesses: { ...b, enabled: true, parking: { ...b.parking, stopInTown: true } } };
      c.nightStop = "shoulder" as Company["nightStop"];
      noteTicket(g.w, c, truck, 250, townNear);
      expect(shoulderNeedOf(g.w, c)).toEqual(off ? null : { t: g.w.t, truckId: truck.id, place: townNear(g.w, truck), fd: 250, count: 1, sumFd: 250 });
    }
    expect(src("rolling.ts")).not.toContain("TICKET_TEXT");
    expect(src("main.tsx")).not.toContain("noteShoulder");
  }, 120_000);
});

// --- Item 5: the reload test ---------------------------------------------------------------------------------------------

/** What the page shows that this batch moves onto the engine: the log, the truck card's lines and Needs you. */
type Shown = { log: string[]; earlier: string[]; trucks: Record<string, unknown>[]; needs: string[] };
async function shownOf(g: TestGame): Promise<Shown> {
  return withGame(g, () => {
    const w = g.w;
    const c = g.carrier!;
    const trucks = (w.trucksByCompany.get(c.id) ?? []).map((t) => ({
      id: t.id,
      status: t.status,
      instead: insteadLine(w, c, t, null),
      sit: t.status === "idle" ? sitFigure(w, t) : null,
      notice: noticeLine(w, c, t),
      runWhy: emptyRunWhyLine(w, c, t),
      hold: holdWords(w, t),
      holdWhy: holdWhy(w, t),
      far: wonFarLine(w, c, t),
      next: nextThree(w, c, t).map((x) => [x.row.l.id, x.mark ? nextMarkLine(w, c, x.mark) : null, nextBidLine(w, x), x.readyT]),
    }));
    return { log: didLines(w, c), earlier: didEarlierLines(w, c), trucks, needs: needs().map((x) => `${x.key}|${x.text}`) };
  });
}
/**
 * The world as the live page keeps it (checkpoint.ts encodeWorld with cuts.ts cutExtras, the cut the live page loads) read
 * back into a new World with a page that has seen nothing of it: no hour is replayed, so no page memory is rebuilt.
 */
function fromCut(g: TestGame): TestGame {
  const text = encodeWorld(g.w, cutExtras(g.w));
  const fresh = newWorld(g.log.seed, g.w.cfg);
  const { w, extras } = decodeWorld(text, { cfg: g.w.cfg, net: fresh.net, feeds: fresh.feeds });
  restoreCutExtras(w, extras as CutExtras);
  const c = w.companies[g.carrier!.id - 1]!;
  return Object.assign(Object.create(TestGame.prototype) as TestGame, { w, log: { ...g.log, acts: [...g.log.acts] }, carrier: c, inView: "carrier", listeners: [], refusedOnRestore: 0, broken: null });
}
/** A reload's lines against the page's own: the same but for a sentence the page alone keeps (didGone, page memory). */
function sameAfterReload(before: Shown, after: Shown): { gone: number } {
  let gone = 0;
  const strip = (s: string): string => s.replace(/ The load it was going to bid on, .+?, (was booked by another carrier before the round|went back to local carriers first as the round opened|was off the board by the round)\./, () => {
    gone++;
    return "";
  });
  expect(after.log.map((s) => strip(s))).toEqual(before.log.map((s) => strip(s)));
  expect(after.earlier.map((s) => strip(s))).toEqual(before.earlier.map((s) => strip(s)));
  expect(after.trucks).toEqual(before.trucks);
  expect(after.needs).toEqual(before.needs);
  return { gone };
}

/** The owner's first booking by hand: the best-paying load on the board the engine takes the booking for. */
function bookFirst(g: TestGame, c: Company, truck: Truck): boolean {
  const rows = boardRows(g.w, c, truck, { dest: "any", maxDh: 400, query: "" }).sort((x, y) => y.profitBook - x.profitBook);
  return rows.some((r) => g.act({ type: "book_load", truckId: truck.id, loadId: r.l.id }).ok);
}

describe("P19 item 5: the reload test", () => {
  it("a month with one owner-operator: at three points the log, the truck card and Needs you read the same after a reload", async () => {
    const g = await TestGame.create(undefined, undefined, 7_199, GAME_RUN);
    const c = g.join("Page P19 Reload", "oo", "LAX")!;
    const truck = g.w.trucksByCompany.get(c.id)![0]!;
    // The owner's first booking by hand (freeEntry.firstBidByHand), then the dispatcher switched on from the sheet with the
    // empty-run order ticked, and the night's stop on the shoulder (so tickets come): all orders the page sends and saves.
    expect(bookFirst(g, c, truck)).toBe(true);
    const x = { ...sheetChoice(g.w, c), emptyRun: true };
    expect(g.act({ type: "set_standing_orders", orders: switchOnOrders(c.orders, x, g.w.cfg.dispatcher.limits.emptyRun.maxMi, defaultEmptyMi(g.w)) }).ok).toBe(true);
    expect(c.orders.some((o) => o.kind === "reposition")).toBe(true);
    if (g.w.cfg.businesses.parking.stopInTown) expect(g.act({ type: "set_night_stop", choice: "shoulder" }).ok).toBe(true);
    const D = g.w.cfg.time.gameMinutesPerDay;
    const start = g.w.t;
    let gone = 0;
    const seen = { noBid: 0, judged: 0, folded: 0, home: 0, noRun: 0 };
    for (const day of [10, 20, 30]) {
      while (g.w.t < start + day * D) g.stepHour();
      const before = await shownOf(g);
      // The page's own save (TestLog, replayed by TestGame.restore) and the live page's cut: neither carries page memory.
      const replayed = await TestGame.restore(JSON.parse(JSON.stringify(g.log)), undefined, undefined, undefined, GAME_RUN);
      expect(replayed.w.t).toBe(g.w.t);
      gone += sameAfterReload(before, await shownOf(replayed)).gone;
      gone += sameAfterReload(before, await shownOf(fromCut(g))).gone;
      const all = [...before.log, ...before.earlier];
      seen.noBid += all.filter((s) => s.includes(": no bid")).length;
      // A no-bid line's reach, or a won bid's owner's figure: the clauses the page kept in its own memory before this batch
      // (limitsui.ts noteClauses, filled hour by hour), which a page loading the cut never had.
      seen.judged += all.filter((s) => / within [\d,]+ mi empty| \(past your /.test(s)).length;
      seen.folded += all.filter((s) => / rounds[.:]/.test(s)).length;
      seen.home += all.filter((s) => s.includes("home empty")).length;
      seen.noRun += all.filter((s) => s.includes("planned no run")).length;
    }
    // The month's log read the engine's record: rounds with no bid, at least one run folded.
    expect(dispatchLogOf(g.w, c.id).length).toBeGreaterThan(0);
    expect(seen.noBid).toBeGreaterThan(0);
    expect(seen.judged).toBeGreaterThan(0);
    console.log(`P19 reload test, lines read at the three points: ${JSON.stringify(seen)}`);
    // The page's one memory of the log (what a Leave-it line named, page batch P17 item 1(d)) is said in no line here: the
    // test reads the Leave-it line only at the three points.
    expect(gone).toBe(0);
  }, 600_000);

  it("with the record off, a reload reads the same too (the plain words), by the live page's cut", async () => {
    const g = await TestGame.create(undefined, undefined, 7_198, GAME_RUN);
    recordOff(g);
    const c = g.join("Page P19 Plain", "oo", "LAX")!;
    const truck = g.w.trucksByCompany.get(c.id)![0]!;
    expect(bookFirst(g, c, truck)).toBe(true);
    const x = { ...sheetChoice(g.w, c), emptyRun: true };
    expect(g.act({ type: "set_standing_orders", orders: switchOnOrders(c.orders, x, g.w.cfg.dispatcher.limits.emptyRun.maxMi, defaultEmptyMi(g.w)) }).ok).toBe(true);
    const D = g.w.cfg.time.gameMinutesPerDay;
    const start = g.w.t;
    while (g.w.t < start + 12 * D) g.stepHour();
    const before = await shownOf(g);
    expect(sameAfterReload(before, await shownOf(fromCut(g))).gone).toBe(0);
    // With the record off, no entry keeps what it was judged against.
    expect(dispatchLogWithNoBids(g.w, c.id).every((e) => !("reachMi" in e) && !("ownerMi" in e))).toBe(true);
  }, 600_000);
});

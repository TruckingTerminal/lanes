import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { dayOf, freeOf, hubMiles, logDispatch, placeLegMiles, placeOfHub, resting, roundT, weekRent, type Company, type DispatchLogEntry, type Load, type StandingOrder, type Truck } from "@lanes/engine";
import type { EconomyConfig } from "@lanes/config";
import { boardRows, vetWall, type BoardRow } from "../src/board.js";
import { closedMonths, monthReport, shownReport } from "../src/books.js";
import { MILESTONE, MONTH } from "../src/copy.js";
import { PENDING, lines44 } from "../src/copy-pending.js";
import { PENDING_RULES } from "../src/copy-pending-rules.js";
import { fdFull, shortDate } from "../src/format.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { ledgerFd, sitCostOf } from "../src/ledger.js";
import { didLine, didLines, insteadLine, nextThree, noticeFate, noticeLine, wouldBidOf, type NextCard } from "../src/limitsui.js";
import { needCardOf, wallAt, wallLine } from "../src/logic.js";
import { firstMonthClose, milestones } from "../src/milestones.js";
import { payLine, wholeLine, type TruckBefore } from "../src/rolling.js";
import { leaseMinimumLine, leasePaidLines, leaseWeekPaid } from "../src/sitsui.js";
import { S } from "../src/state.js";
import { truckNumber } from "../src/trucknos.js";
import { spentName } from "../src/ui/MonthReport.js";
import { outOfView, STEP_CARD, tabOpenScroll } from "../src/ui/Walkthrough.js";
import { whenAt } from "../src/windowsui.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P16 of the dispatcher's set (2026-12-11): 1 "Leave it" for a truck on a job; 2 an empty run announced as the
 * engine will run it; 3 Julia's steps come into view and a tab opens at its top; 4 the vetting line; 5 the lease minimum
 * last week and on Money; 6 the month's rows take the pay cards' names where they are the same; 7 Needs you: 1 lands on its
 * card; 8 the home buttons; 9 idle fuel on days off; 10 small things. Levers set in the test, not read from live.ts.
 */
type Limits = EconomyConfig["dispatcher"]["limits"];
const withLimits = (g: TestGame, x: Partial<Limits>): void => {
  g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, ...x } } };
};
/** A new config object: the page's memos (wouldBidOf, exits.ts movesFor) are read again (they key on the config). */
const fresh = (g: TestGame): void => {
  g.w.cfg = { ...g.w.cfg };
};
const REACH = { enabled: true, perDay: 1, capMult: 5, capMi: 800 };
const ALL_ON: Partial<Limits> = { enabled: true, repositionPays: true, rentCredit: { enabled: true, share: 1 }, reach: REACH };
const here = dirname(fileURLToPath(import.meta.url));
const src = (...p: string[]): string => readFileSync(join(here, "..", "src", ...p), "utf8");
const engineSrc = (f: string): string => readFileSync(join(here, "..", "..", "..", "packages", "engine", "src", f), "utf8");

async function game(seed = 5_353): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P16 Freight", "oo", "LAX")!;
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
/** The dispatcher on, inside the limits, its floor at `floor` over break-even, the region `radius` (null: anywhere), 180 mi empty. */
async function sitting(seed?: number, floor = 0, radius: number | null = null): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const x = await game(seed);
  withLimits(x.g, ALL_ON);
  x.c.firstHandBidDay = 0;
  const keep = PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "floor" && o.kind !== "region").map((o) => (o.kind === "bid" || o.kind === "bookNow" ? { ...o, maxDeadheadMi: 180 } : o));
  const orders: StandingOrder[] = [...keep, { kind: "floor", breakEvenPlusPct: floor }, { kind: "region", radiusMi: radius }];
  expect(x.g.act({ type: "set_standing_orders", orders }).ok).toBe(true);
  return x;
}
/** A load from `hub` on its `nth` lane out, open, at these figures. */
function loadFrom(g: TestGame, truck: Truck, hub: number, x: Partial<Load>, nth = 0): Load {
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
/** A load the dispatcher bids on: Book now under its break-even, a ceiling well over it (as P15's item 1 built one). */
function biddable(g: TestGame, c: Company, truck: Truck, nth: number, over = 1.6): Load {
  const l = loadFrom(g, truck, truck.hub, { bookNow: 29, ceiling: 30 }, nth);
  const be = rowOf(g, c, truck, l).be;
  l.bookNow = Math.round(be * 0.97 * 100) / 100;
  l.ceiling = Math.round(be * over * 100) / 100;
  l.spotShipperRate = l.shipperRate = l.ceiling * 1.2;
  return l;
}
const noBidCard = (g: TestGame, c: Company, truck: Truck, l: Load): NextCard => ({ row: rowOf(g, c, truck, l), bid: null, mark: null }) as unknown as NextCard;
/** A hub `lo` to `hi` miles from the truck with lanes out of it. */
const hubAt = (g: TestGame, truck: Truck, lo: number, hi: number): number =>
  g.w.net.hubs.map((_, i) => i).find((h) => hubMiles(g.w, truck.hub, h) > lo && hubMiles(g.w, truck.hub, h) < hi && g.w.net.lanes.some((y) => y.origin === h && y.dest !== h))!;

describe("1: 'Leave it' for a truck on a job", () => {
  it("the words: not yet planned; planned with no bid; one bid; several; the card's own load among them", () => {
    const rules = "loads that end anywhere, at break-even +5% or better, up to 180 mi empty";
    expect(PENDING.insteadNotFree(12, "Fri 14:00", "Fri 06:00", rules)).toBe(
      "The truck is free about Fri 14:00, often sooner. Leave it and your dispatcher bids from 12 h before that, first at Fri 06:00, give or take a round. It bids on loads that end anywhere, at break-even +5% or better, up to 180 mi empty. It might win none.",
    );
    expect(PENDING.insteadNoBid("Fri 18:00", rules, "job")).toBe(
      "If you leave it, your dispatcher has no load to bid on at Fri 18:00 as things stand, so the truck might sit once it's empty. It bids on loads that end anywhere, at break-even +5% or better, up to 180 mi empty.",
    );
    const top = { lane: "Columbus, GA → Edwardsville, IL", rate: "2.21", profit: "+14" };
    expect(PENDING.insteadOtherBids("Sun 18:00", 1, 1, top, rules, "job")).toBe(
      // Page batch P22, item 1: with its limits the line ran past six lines, so the limits go (they stand on the card).
      "Leave it and your dispatcher bids at Sun 18:00 on 1 other load, not this one: Columbus, GA → Edwardsville, IL at 2.21/mi, about +14 if it wins. Another carrier could book it first, or the bid could lose. Either way, the truck sits once it's empty.",
    );
    expect(PENDING.insteadOtherBids("Sun 18:00", 3, 3, top, rules, "job")).toBe(
      // Page batch P22, item 1: the limits go, then the caution shortens.
      "Leave it and your dispatcher bids at Sun 18:00 on 3 other loads, not this one. The best one makes about +14 (Columbus, GA → Edwardsville, IL at 2.21/mi). It'll win one at most, maybe none.",
    );
    // No card above it (nothing in reach pays by the cards' test): no "other", no "not this one".
    expect(PENDING.insteadOtherBids("Sun 18:00", 2, 0, null, rules, "job", null, false)).toBe(
      "Leave it and your dispatcher bids at Sun 18:00 on 2 loads. It'll win one at most, maybe none: bids can lose, and other carriers can book loads first. If none wins, the truck sits once it's empty.",
    );
    // (b) The card's own load among them: never the card's bid a second time.
    expect(PENDING.insteadAlsoBids("Tue 18:00", 0, 0, null)).toBe("It's the only load it bids on at Tue 18:00. Another carrier could book it first, or the bid could lose. Either way, the truck sits.");
    expect(PENDING.insteadAlsoBids("Tue 18:00", 1, 1, null, "job")).toBe(
      "Your dispatcher also bids at Tue 18:00 on 1 other load. It'll win one at most, maybe none: bids can lose, and other carriers can book loads first. If none wins, the truck sits once it's empty.",
    );
    expect(PENDING.insteadAlsoBids("Tue 18:00", 1, 1, top)).toBe(
      "Your dispatcher also bids at Tue 18:00 on 1 other load, which makes more if it wins: Columbus, GA → Edwardsville, IL at 2.21/mi, about +14. It'll win one at most, maybe none.",
    );
    expect(PENDING.insteadAlsoBids("Tue 18:00", 3, 2, top)).toBe(
      "Your dispatcher also bids at Tue 18:00 on 3 other loads. The best of the 2 on your board makes about +14 (Columbus, GA → Edwardsville, IL at 2.21/mi). It'll win one at most, maybe none.",
    );
    // An idle truck under a standing notice that runs: no "sits", the notice line says the run.
    expect(PENDING.insteadNoBid("Fri 18:00", rules, "runs")).toBe("If you leave it, your dispatcher has no load to bid on at Fri 18:00 as things stand. It bids on loads that end anywhere, at break-even +5% or better, up to 180 mi empty.");
    expect("nextJobBids" in PENDING).toBe(false);
  });

  it("a truck on a long job: not yet planned (when it starts, by the engine's own figures), then planned: each form", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    // Page batch P20, item 5: planned from the latest time, as this test was written for (windows.planFromUsual off); the
    // usual time's form is dispatcher-p20-page's.
    w.cfg = { ...w.cfg, windows: { ...w.cfg.windows!, planFromUsual: false } };
    clearBoard(g);
    // The longest lane out: the truck is free well past 12 hours on.
    const lanes = w.net.lanes.filter((y) => y.origin === truck.hub && y.dest !== truck.hub);
    const nth = lanes.reduce((b, y, i) => (placeLegMiles(w, placeOfHub(y.origin), placeOfHub(y.dest)) > placeLegMiles(w, placeOfHub(lanes[b]!.origin), placeOfHub(lanes[b]!.dest)) ? i : b), 0);
    const long = loadFrom(g, truck, truck.hub, {}, nth);
    expect(g.act({ type: "book_load", truckId: truck.id, loadId: long.id }).ok).toBe(true);
    const hours = w.cfg.windows!.planAheadHoursHuman;
    let notFree = 0;
    let planned = 0;
    let predicted: number | null = null;
    let agreed: boolean | null = null;
    let seen: object | null = null;
    let lastFree: number | null = null;
    await withGame(g, () => {
      for (let h = 0; h < 120 && truck.status !== "idle" && planned < 3; h++) {
        fresh(g);
        if (truck.nextLoadId === undefined) {
          const ans = wouldBidOf(w, c, truck)!;
          const line = insteadLine(w, c, truck);
          if (ans.skip === "notFree") {
            notFree++;
            const free = freeOf(w, truck);
            expect(free.run.t - w.t).toBeGreaterThan(hours * 60);
            let r = w.round + 1;
            while (roundT(w, r) < free.run.t - hours * 60) r++;
            predicted = roundT(w, r);
            lastFree = free.run.t;
            expect(line.startsWith(`The truck is free about ${whenAt(w, free.run.t)}, often sooner.`) && line.includes(`Leave it and your dispatcher bids from ${hours} h before that, first at ${whenAt(w, predicted)}, give or take a round. It bids on loads that end anywhere`)).toBe(true);
            expect(line.endsWith(". It might win none.")).toBe(true);
          } else if (ans.skip === null) {
            // The first answer that reads the truck: by the engine's rule (free within the hours of now), and, where the
            // engine's free time held since the last reading, for the round the line named (or the next, if it ran).
            if (planned === 0 && predicted !== null) {
              const free = freeOf(w, truck).run.t;
              expect(free - w.t).toBeLessThanOrEqual(hours * 60);
              agreed = Math.abs(free - lastFree!) >= 1 || ans.roundT === predicted || ans.roundT === predicted + 12 * 60;
              seen = { t: w.t, roundT: ans.roundT, free, lastFree, round: w.round };
            }
            planned++;
            const when = whenAt(w, ans.roundT);
            if (ans.bids.length === 0) expect(line.startsWith(`If you leave it, your dispatcher has no load to bid on at ${when} as things stand, so the truck might sit once it's empty. It bids on `)).toBe(true);
            else {
              expect(line.startsWith(`Leave it and your dispatcher bids at ${when} on ${ans.bids.length} load`)).toBe(true);
              expect(line.endsWith(" the truck sits once it's empty.")).toBe(true);
            }
            // With bids made up for the case (the answer is the memo's own object): one, several, the card's own.
            const saved = [...ans.bids];
            ans.bids.splice(0, ans.bids.length, { ...(saved[0] ?? ({ rate: 3, loadId: 0 } as never)), loadId: 9_999_991 });
            // Page batch P22, item 1: the limits only where the line fits six lines with them.
            expect(insteadLine(w, c, truck)).toMatch(new RegExp(`^Leave it and your dispatcher bids at ${when} on 1 load\\. (It takes .+ )?Another carrier could book it first, or the bid could lose\\. Either way, the truck sits once it's empty\\.$`));
            expect(lines44(insteadLine(w, c, truck))).toBeLessThanOrEqual(6);
            ans.bids.push({ ...ans.bids[0]!, loadId: 9_999_992 });
            expect(insteadLine(w, c, truck)).toMatch(/ on 2 loads\. (It takes .+ )?It'll win one at most, maybe none: bids can lose, and other carriers can book loads first\. If none wins, the truck sits once it's empty\.$/);
            ans.bids.splice(0, ans.bids.length, ...saved);
          }
          expect(line).not.toContain("nothing your dispatcher would bid on");
        }
        g.stepHour();
      }
    });
    console.log("P16 item 1 job:", { notFree, planned, agreed, predicted, seen });
    expect(notFree).toBeGreaterThan(0);
    expect(planned).toBeGreaterThan(0);
    expect(agreed).toBe(true);
  }, 300_000);

  it("an idle truck: under a card the round bids on, only what the card's line doesn't say; a skip, the rules", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    const one = biddable(g, c, truck, 0);
    const two = biddable(g, c, truck, 1, 2.4);
    fresh(g);
    await withGame(g, () => {
      const ans = wouldBidOf(w, c, truck)!;
      expect(ans.skip).toBeNull();
      expect(ans.bids.map((b) => b.loadId).sort()).toEqual([one.id, two.id].sort());
      // Book now over the floor, the answer kept (the memo's, read before), so the cards show (as P14's item 3 built one).
      for (const l of [one, two]) l.bookNow = Math.round(ans.bids.find((x) => x.loadId === l.id)!.floor * 1.1 * 100) / 100;
      const cards = nextThree(w, c, truck);
      const card = cards.find((x) => x.bid && x.row.l.id === one.id) ?? cards.find((x) => x.bid);
      expect(card).toBeDefined();
      const line = insteadLine(w, c, truck, card!);
      console.log("P16 item 1 (b):", line);
      const when = whenAt(w, ans.roundT);
      expect(line.startsWith(`Your dispatcher also bids at ${when} on 1 other load`)).toBe(true);
      // Page batch P22, item 1: the long caution where it fits six lines, else the short one.
      expect(line.endsWith("It'll win one at most, maybe none: bids can lose, and other carriers can book loads first. If none wins, the truck sits.") || line.endsWith(". It'll win one at most, maybe none.")).toBe(true);
      expect(lines44(line)).toBeLessThanOrEqual(6);
      // Never the card's own bid a second time.
      expect(line).not.toContain(card!.bid!.rate.toFixed(2) + "/mi");
      // The other's figure only where it makes more than the card's.
      const other = cards.find((x) => x.row.l.id !== card!.row.l.id && x.bid);
      if (other?.bid && other.bid.profitFd > card!.bid!.profitFd + 0.5) expect(line).toContain("which makes more if it wins");
      else expect(line).not.toContain("which makes more");
      // A skip: no bid at that round as things stand, then the rules (the producer's amendment).
      (ans as { skip: string | null }).skip = "coverage";
      expect(insteadLine(w, c, truck, card!)).toBe(PENDING.insteadSkip(whenAt(w, ans.roundT), insteadLine(w, c, truck, card!).replace(/^.*When it does bid, it bids on /, "").replace(/\.$/, "")));
      expect(insteadLine(w, c, truck, card!)).toMatch(/^If you leave it, your dispatcher won't bid for this truck at .+ as things stand\./);
      // A driver on days off: no bid until they end.
      (ans as { skip: string | null }).skip = "daysOff";
      expect(insteadLine(w, c, truck, card!)).toMatch(/^Leave it and your dispatcher won't bid for this truck while its driver is on days off/);
    });
  }, 300_000);
});

describe("2: an empty run announced as the engine will run it", () => {
  it("the words: the plan that won't run, why, and what the engine does next; the log; Needs you", () => {
    expect(PENDING.noticeWontRun("Indianapolis, IN", "Sat 18:00", "322", "259", true, "loads", null, "Sat 18:00", "another")).toBe(
      "Your dispatcher planned an empty run to Indianapolis, IN at Sat 18:00 (322 mi, about 259 FD from cash). No load there pays this truck now, so as things stand it won't run. It checks again at Sat 18:00 and might pick another market then.",
    );
    expect(PENDING.noticeWontRun("Indianapolis, IN", "Sat 18:00", "322", "259", true, "loads", null, "Sat 18:00", "none")).toBe(
      "Your dispatcher planned an empty run to Indianapolis, IN at Sat 18:00 (322 mi, about 259 FD from cash). No load there pays this truck now, so as things stand it won't run. It checks again at Sat 18:00, but no other market works right now either.",
    );
    expect(PENDING.noticeWontRun("Reno, NV", "Sat 18:00", "322", "259", false, "paysHere", null, "Sat 06:00", null)).toBe(
      "Your dispatcher planned an empty run to Reno, NV at Sat 18:00 (322 mi, about 259 FD). A load in reach now pays from where this truck is, so as things stand it won't run. It checks again at Sat 06:00.",
    );
    expect(PENDING.noticeWontRun("Reno, NV", "Sat 18:00", "322", "259", true, "region", null, "Sat 06:00", "none")).toContain("That market is outside your home region, so as things stand it won't run.");
    expect(PENDING.needNoticeWont("Truck 1", "Indianapolis, IN", "Sat 18:00", "loads")).toBe("Truck 1's planned empty run to Indianapolis, IN at Sat 18:00 won't go as things stand: no load there pays it now");
    expect(PENDING.didNoticePost("Fri 06:00", 1, "Reno, NV", "Sat 18:00", { fd: "259", cash: true })).toBe(
      "Fri 06:00 · Truck 1: your dispatcher planned an empty run to Reno, NV at Sat 18:00, about 259 FD from cash. It goes only if a load there still pays then and nothing in reach pays from where the truck is.",
    );
    expect(PENDING.didNoticeRepost("Fri 06:00", 1, "Reno, NV", "no load there pays this truck now", "Boise, ID", "Sat 18:00", { fd: "300", cash: false })).toBe(
      "Fri 06:00 · Truck 1 won't go to Reno, NV: no load there pays this truck now. Your dispatcher planned an empty run to Boise, ID at Sat 18:00 instead, about 300 FD. It goes only if a load there still pays then.",
    );
    for (const s of [PENDING.didNoticePost("a", 1, "b", "c"), PENDING.didNoticeRepost("a", 1, "b", "c", "d", "e"), PENDING.needNoticeWont("T", "h", "w", "cash")]) expect(s).not.toMatch(/\b[Rr]uns? empty\b|Will run/);
    // Needs you's row takes it where the engine's test fails (logic.tsx needsInView).
    expect(src("logic.tsx")).toContain("fate && fate.cause !== null ? PENDING.needNoticeWont(truckName(t), hub, when, fate.cause) : PENDING.needNotice(");
    // The engine's test at the round (board.ts repositionPaid), which noticeFate mirrors.
    const board = engineSrc("board.ts");
    expect(board).toContain("if (pays.here()) return withdrawNotice(w, company, truck, \"paysHere\");");
    expect(board).toContain("const cause = pays.fails(n.hub);");
    expect(board).toContain("postNotice(w, company, truck, pays, next, { hub: n.hub, cause });");
  });

  it("a notice outside the region: never 'Runs', and the engine does not run it; one whose market pays: 'Runs', and Leave it agrees", async () => {
    const { g, c, truck } = await sitting(undefined, 0, 100);
    const w = g.w;
    clearBoard(g);
    const far = hubAt(g, truck, 250, 600);
    const post = (hub: number): void => {
      const round = w.round + 1;
      truck.moveNotice = { round, hub, postedRound: w.round, emptyMi: 400, payingLoads: 1, dueT: roundT(w, round), costFd: 300, cashFd: 300, via: "order" };
    };
    post(far);
    loadFrom(g, truck, far, {});
    fresh(g);
    const away = loadFrom(g, truck, hubAt(g, truck, 700, 2_000), {});
    await withGame(g, () => {
      const fate = noticeFate(w, c, truck)!;
      expect(fate.cause).toBe("region");
      const line = noticeLine(w, c, truck)!;
      console.log("P16 item 2 region:", line);
      expect(line.startsWith("Your dispatcher planned an empty run to ")).toBe(true);
      expect(line).toContain("That market is outside your home region, so as things stand it won't run.");
      expect(line).not.toMatch(/^Runs/);
      // Beside it the truck may sit: the run does not go.
      const leave = insteadLine(w, c, truck, noBidCard(g, c, truck, away));
      if (/no load to bid on/.test(leave) && !/ bids at /.test(leave)) expect(leave).toContain("so the truck might sit");
    });
    // The engine at the round: it never runs where the hub fails.
    const r0 = w.round;
    for (let h = 0; h < 30 && w.round < r0 + 2; h++) g.stepHour();
    expect(truck.status === "repositioning" && truck.targetHub === far).toBe(false);

    // The region anywhere and a paying load at the notice's hub: the line runs, and Leave it says nothing of sitting.
    const b = await sitting(5_353);
    clearBoard(b.g);
    const hub2 = hubAt(b.g, b.truck, 250, 600);
    const w2 = b.g.w;
    const round = w2.round + 1;
    b.truck.moveNotice = { round, hub: hub2, postedRound: w2.round, emptyMi: 400, payingLoads: 1, dueT: roundT(w2, round), costFd: 300, cashFd: 300, via: "order" };
    loadFrom(b.g, b.truck, hub2, {});
    const away2 = loadFrom(b.g, b.truck, hubAt(b.g, b.truck, 700, 2_000), {});
    fresh(b.g);
    await withGame(b.g, () => {
      const fate = noticeFate(w2, b.c, b.truck)!;
      expect(fate.cause).toBeNull();
      const line = noticeLine(w2, b.c, b.truck)!;
      console.log("P16 item 2 pays:", line);
      expect(line.startsWith("This truck runs empty to ")).toBe(true);
      const leave = insteadLine(w2, b.c, b.truck, noBidCard(b.g, b.c, b.truck, away2));
      console.log("P16 item 2 pays, Leave it:", leave);
      expect(leave).not.toContain("might sit");
      expect(leave).not.toContain("the truck sits");
    });
  }, 300_000);
});

describe("3: Julia's steps come into view, and a tab opens at its top", () => {
  it("a tab's tap: her step's top under the bar where one shows, else every box at its top; out of view, by the bar and the foot", () => {
    const boxes = [{ scrollTop: 1_461 }, { scrollTop: 300 }];
    const tops: Element[] = [];
    expect(tabOpenScroll(null, boxes, (el) => tops.push(el))).toBe("top");
    expect(boxes.map((b) => b.scrollTop)).toEqual([0, 0]);
    expect(tops.length).toBe(0);
    const step = {} as Element;
    boxes[0]!.scrollTop = 900;
    expect(tabOpenScroll(step, boxes, (el) => tops.push(el))).toBe("step");
    expect(tops).toEqual([step]);
    expect(boxes[0]!.scrollTop).toBe(900);
    // Her card above the view (P15's −90 against a view from 438), inside it, or under its foot.
    expect(outOfView(-90, 438, 1_200)).toBe(true);
    expect(outOfView(500, 438, 1_200)).toBe(false);
    expect(outOfView(1_180, 438, 1_200)).toBe(true);
    expect(STEP_CARD).toBe(".panelbox > .walk.moment");
    // Only the tab bar's own tap opens a tab at its top; the pay card's OK brings her step into view.
    expect(src("ui", "Rack.tsx")).toMatch(/setTab\([^)]*\);\s*\n?\s*tabTop\(\);/);
    // Pay day: both cards close through closePayCard, which brings her step into view once the last card goes.
    expect(src("ui", "panels", "Rolling.tsx")).toContain("if (!S.delivered) stepIntoView();");
  });
});

describe("4: the vetting line says whose rule it is and what is open", () => {
  it("one load held and several, strict and standard; the ways out", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    const k = w.cfg.fraud.vetting;
    loadFrom(g, truck, truck.hub, { vet: 2 }, 0);
    fresh(g);
    await withGame(g, () => {
      const wall = wallAt(truck);
      expect(wall.vet).toEqual({ kind: "strict", n: 1 });
      const age = dayOf(w.t, w.cfg) - c.authority.since;
      const line = wallLine(truck);
      console.log("P16 item 4 one:", line);
      expect(line).toBe(`Truck ${truckNumber(w, truck)} is idle at ${w.net.places[truck.place]!.name}. 1 load near here is from a broker that vets strictly. You need ${k.strict.minAuthorityDays} days in business and ${k.strict.minDelivered} loads delivered, and you have ${age} ${age === 1 ? "day" : "days"} and ${c.delivered} ${c.delivered === 1 ? "load" : "loads"}.`);
    });
    loadFrom(g, truck, truck.hub, { vet: 2 }, 1);
    g.w.t += 1;
    await withGame(g, () => expect(wallLine(truck)).toContain(". 2 loads near here are from brokers that vet strictly. You need "));
    clearBoard(g);
    const std = loadFrom(g, truck, truck.hub, { vet: 1 }, 0);
    g.w.t += 1;
    await withGame(g, () => {
      expect(vetWall(w, c, std)).toBe("standard");
      expect(wallLine(truck)).toBe(`Truck ${truckNumber(w, truck)} is idle at ${w.net.places[truck.place]!.name}. 1 load near here is from a broker that vets. You need ${k.standard.minAuthorityDays} days in business, and you reach that on ${shortDate(c.authority.since + k.standard.minAuthorityDays)}.`);
    });
    // The ways out the card shows.
    expect(PENDING.vetOpen(true, "Ways out")).toBe("Other loads are open to you. Press Book now on one farther out, or move the truck (Ways out, below).");
    expect(PENDING.vetOpen(true, null)).toBe("Other loads are open to you. Press Book now on one farther out.");
    expect(PENDING.vetOpen(false, "Run empty")).toBe("Other loads are open to you if you move the truck (Run empty, below).");
    expect(PENDING.vetOpen(false, null)).toBeNull();
    expect(PENDING.stuckVet(1, "Bowling Green", 1, "strictDate", 90, 25, 40, 30, "Mar 31")).toBe("Truck 1 is idle at Bowling Green. 1 load near here is from a broker that vets strictly. You need 90 days in business, and you reach that on Mar 31.");
    expect(src("ui", "panels", "Fleet.tsx")).toContain('<p class="small vetopen">');
  }, 300_000);
});

describe("5: the lease minimum last week, and on Money", () => {
  it("Money's row at 0, part and all paid; the Monday lines: paid by loads, part from cash, no minimum", async () => {
    expect(PENDING.moneyLeaseMinNote("25%", "0", "318", false, "Mon 00:00")).toBe("The lessor's 25% of each load pays it first. So far this week, 0 of 318 is paid. Only what's still unpaid when the week closes, Mon 00:00, comes out of cash.");
    expect(PENDING.moneyLeaseMinNote("25%", "200", "318", false, "Mon 00:00")).toBe("The lessor's 25% of each load pays it first. So far this week, 200 of 318 is paid. Only what's still unpaid when the week closes, Mon 00:00, comes out of cash.");
    expect(PENDING.moneyLeaseMinNote("25%", "318", "318", true, "Mon 00:00")).toBe("The lessor's 25% of each load pays it first. All 318 is paid this week, so nothing comes out of cash at Mon 00:00.");
    expect(PENDING.todayLeasePaid("318")).toBe("Last week's lease minimum, 318, was paid by the lessor's share of your loads. Nothing came out of cash.");
    expect(PENDING.todayLeasePaid("318", 2)).toBe("Truck 2's lease minimum last week, 318, was paid by the lessor's share of your loads. Nothing came out of cash.");
    expect(PENDING.todayLeaseMinimum("118", "318", "200", "Mon 00:00")).toBe("Last week's lease minimum was 318. The lessor's share of your loads paid 200, and 118 came out of cash at Mon 00:00.");

    const { g, c, truck } = await sitting();
    const w = g.w;
    await withGame(g, () => {
      const r = weekRent(w, truck)!;
      const x = leaseWeekPaid(w, c)!;
      // Page batch P20, item 10: the minimum in the ledger's cents first, the figure the week's close posts.
      expect(x.minFd).toBe(Math.round(ledgerFd(r.minimumFd)));
      expect(x.paidFd).toBe(Math.min(Math.round(ledgerFd(r.minimumFd)), Math.round(r.paidFd)));
    });
    // A week played to its close: the engine's own line where cash paid part, else the books' line that the loads paid it.
    const seen: { minimumFd: number; paidFd: number; takenFd: number; truckId: number; companyId: number }[] = [];
    g.onEvent((e) => {
      if (e.kind === "leaseMinimum" && e.companyId === c.id) seen.push(e);
    });
    const day = w.cfg.time.gameMinutesPerDay;
    while (dayOf(w.t, w.cfg) % 7 !== 0 || dayOf(w.t, w.cfg) === 0) g.stepHour();
    await withGame(g, () => {
      const lines = leasePaidLines(w, c);
      console.log("P16 item 5 Monday:", seen, lines);
      if (seen.length > 0) {
        expect(lines).toEqual([]);
        expect(leaseMinimumLine(w, seen[0]!)).toMatch(/^Last week's lease minimum was [\d,]+: /);
      } else expect(lines).toEqual([PENDING.todayLeasePaid(fdFull(Math.round(ledgerFd(weekRent(w, truck)?.minimumFd ?? 0))))]);
      // The day after, nothing.
    });
    w.t += day;
    await withGame(g, () => expect(leasePaidLines(w, c)).toEqual([]));
    w.t -= day;
    // A week with no minimum (leases off): nothing.
    g.w.cfg = { ...g.w.cfg, freeEntry: { ...g.w.cfg.freeEntry, leases: { ...g.w.cfg.freeEntry.leases, enabled: false } } };
    await withGame(g, () => expect(leasePaidLines(w, c)).toEqual([]));
    // Money draws the row's note; Today draws the lines.
    expect(src("ui", "panels", "Money.tsx")).toContain('class="small muted leasemin"');
    expect(src("ui", "panels", "Fleet.tsx")).toContain('class="small leasepaid"');
    // The engine keeps nothing of a week its shares paid (capacity.ts chargeMinimumRent posts and tells only a shortfall).
    expect(engineSrc("capacity.ts")).toMatch(/if \(short > 0\)/);
  }, 300_000);
});

describe("6: the month's rows take the pay cards' names where they are the same", () => {
  it("a played month: each renamed row against the cards' sum", async () => {
    const { g, c, truck } = await game(5_353);
    const w = g.w;
    withLimits(g, ALL_ON);
    const before = new Map<number, TruckBefore>();
    const cards: { day: number; lessor: number; settlement: number }[] = [];
    g.onEvent((e) => {
      if (e.kind !== "delivered" || e.companyId !== c.id) return;
      const t = w.trucks[e.truckId - 1];
      const l = w.loads.get(e.loadId);
      if (!t || !l) return;
      const line = wholeLine(payLine(w, t, l, e.grossFd, e.costFd, before.get(t.id) ?? { emptyMi: 0, depositFd: t.depositFd ?? 0 }, e.rentOwedFd));
      cards.push({ day: dayOf(w.t, w.cfg), lessor: line.lessor, settlement: line.settlement });
    });
    const row = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).find((x) => !x.block && x.profitBook > 0)!;
    expect(g.act({ type: "book_load", truckId: truck.id, loadId: row.l.id }).ok).toBe(true);
    expect(g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS }).ok).toBe(true);
    for (let h = 0; h < 75 * 24 && closedMonths(w, c).length < 2; h++) {
      for (const t of w.trucksByCompany.get(c.id) ?? []) before.set(t.id, { emptyMi: t.emptyMi, depositFd: t.depositFd ?? 0 });
      g.stepHour();
    }
    const months = closedMonths(w, c).map((m) => shownReport(monthReport(m)));
    let renamed = 0;
    await withGame(g, () => {
      months.forEach((r, i) => {
        for (const line of ["lessor", "settlement"] as const) {
          const x = r.spent.find((y) => y.line === line);
          if (!x) continue;
          const name = spentName(r, line, x.fd);
          const mine = cards.filter((y) => y.day >= r.fromDay && y.day < r.closedDay);
          const sum = mine.reduce((a, y) => a + y[line], 0);
          const n = mine.length;
          console.log("P16 item 6:", i, line, { name, fd: x.fd, onCard: r.offCard?.onCard?.[line], cards: sum, n, from: r.fromDay, closed: r.closedDay, days: mine.map((y) => y.day), all: cards.map((y) => [y.day, y[line]]) });
          // The producer's amendment: the lessor's row keeps the month's name (a card's lessor row leaves out the part of
          // the share that paid the week's lease minimum, so the cards' figures do not sum to it).
          if (line === "lessor") {
            expect(name).toBe(MONTH.row.lessor);
            continue;
          }
          if (name === MONTH.row[line]) continue;
          renamed++;
          expect(name).toMatch(/^The settlement fee, \d+(\.\d+)?%$/);
          expect(Math.abs(r.offCard!.onCard![line]! - x.fd)).toBeLessThan(0.5);
          // The cards' whole rows sum to it within their rounding.
          expect(Math.abs(sum - x.fd)).toBeLessThanOrEqual(n / 2 + 0.5);
        }
      });
    });
    console.log("P16 item 6 renamed:", renamed);
    expect(renamed).toBeGreaterThan(0);
    // A row with more in it than the cards keeps the month's name.
    const r = months[0]!;
    await withGame(g, () => {
      const x = r.spent.find((y) => y.line === "settlement");
      if (x) expect(spentName(r, "settlement", x.fd + 318)).toBe(MONTH.row.settlement);
    });
  }, 600_000);
});

describe("7: a tap on 'Needs you: 1' lands on what needs you", () => {
  /** A minimal element: its classes, its attributes and its parent, for needCardOf. */
  const el = (cls: string[], attrs: string[] = [], parent: unknown = null) => {
    const self = {
      classList: { contains: (c: string) => cls.includes(c) },
      hasAttribute: (a: string) => attrs.includes(a),
      closest: (sel: string): unknown => {
        const want = sel.replace(/^\./, "");
        let at: unknown = self;
        while (at) {
          const x = at as { classList: { contains: (c: string) => boolean }; parent: unknown };
          if (x.classList.contains(want)) return at;
          at = x.parent;
        }
        return null;
      },
      parent,
    };
    return self as unknown as Element & { parent: unknown };
  };
  it("one need with a card of its own and one without; the cause", () => {
    const needCard = el(["card", "alert"], ["data-need"]);
    expect(needCardOf(needCard)).toBe(needCard);
    const truckCard = el(["card", "truck"]);
    const row = el(["needrow"], ["data-need"], truckCard);
    expect(needCardOf(row)).toBe(truckCard);
    // The notice's target: a line inside the truck card that is no need's own: no card, so the tap opens the list.
    const noticeline = el(["noticeline"], [], el(["card", "alert"], ["data-need"]));
    expect(needCardOf(noticeline)).toBeNull();
    expect(needCardOf(el(["plain"], [], truckCard))).toBe(truckCard);
    expect(needCardOf(null)).toBeNull();
    const bar = src("ui", "TopBar.tsx");
    expect(bar).toContain("openNeed(list[0]!, () => setOpen(true))");
    expect(src("logic.tsx")).toContain('target: ".noticeline"');
  });
});

describe("8: the home buttons say what they do", () => {
  it("every string that named the old buttons", () => {
    expect(PENDING.sendHomeWork).toBe("Run home now, then keep working");
    expect(PENDING.homeTimeDays(5)).toBe("Run home now for 5 days off");
    expect(PENDING.homeTimeDays(1)).toBe("Run home now for 1 day off");
    expect(PENDING_RULES.sendHomeNowWork).toBe("Run home now, then keep working");
    expect(PENDING_RULES.sendHomeNowDays(5)).toBe("Run home now for 5 days off");
    expect(PENDING_RULES.homeAfterWork(true)).toBe("Run home after this load, then keep working");
    expect(PENDING_RULES.homeAfterWork(false)).toBe("Run home after this run, then keep working");
    expect(PENDING.headHomeAfterDays(5, true)).toBe("Head home after this load for 5 days off");
    expect(PENDING.headHomeAfterDays(5, false)).toBe("Head home after this run for 5 days off");
    expect(PENDING.sendHomeWorkToast).toBe("Running home empty, then back to work from there");
    expect(PENDING.sendHomeWorkDoes).toBe("Runs the truck empty to your home hub. No days off: it keeps working from there.");
    expect(PENDING_RULES.homeAfterWorkToast).toBe("Runs home after this run, then keeps working");
    expect(PENDING_RULES.turnedWorkToast).toBe("Turned toward home: it keeps working from there, with no days off");
    expect(PENDING.sitConfirmRun("310", "243", true, true)).toBe("Run it home, then keep working? 310 mi empty · about 243 FD from cash");
    expect(PENDING.homeConfirmDays("310", "243", true, 5)).toBe("Run it home for 5 days off? 310 mi empty · about 243 FD from cash");
    expect(PENDING.sitConfirmHomeGo).toBe("Run home");
    expect(PENDING.homeConfirmDaysGo).toBe("Run home");
    expect(PENDING.afterHomeConfirm(null, null, null, false, true)).toBe("Run it home after this load, then keep working? It runs home empty once a job ends with no load booked ahead. You can't call it off later.");
    expect(PENDING.afterDaysConfirm("150", 2, 5, null, null, true)).toBe("Head home after this load for 5 days off? On a load toward home, or empty once it's within 150 mi or waits 2 days. You can't call it off later.");
    // No string or button keeps the old names.
    // The code, not the comments that tell the batches' history.
    const code = (x: string): string => x.split("\n").filter((y) => !/^\s*(\/\/|\*|\/\*)/.test(y)).join("\n");
    const all = [src("copy-pending.ts"), src("copy-pending-rules.ts"), src("ui", "panels", "Fleet.tsx")].map(code).join("\n");
    for (const old of ["Send home · back to work", "Send home now · back to work", "Send home after this run · back to work", '"Home time · ', "`Home time · ", "Send home now · Home time"]) expect(all).not.toContain(old);
    expect(src("ui", "panels", "Fleet.tsx")).toContain("{PENDING.headHomeAfterDays(days, t.loadId !== null)}");
  });
});

describe("9: Money's idle fuel note is true on days off", () => {
  it("the engine charges an idle truck with a driver on it at the day's end, on the driver's days off too", async () => {
    expect(PENDING.moneyIdleFuelNote).toBe("You pay this at the end of each day for a truck that sits idle with a driver on it, even on the driver's days off, and for each night's rest on the road.");
    // The engine's rule (step.ts): idle, a company's, a driver on it; days off change nothing while
    // labor.homeRun.noIdleFuelOnDaysOff is off, as it is in this world.
    expect(engineSrc("step.ts")).toContain('if (truck.status === "idle" && truck.companyId && truck.driverId && idleFuel > 0 && !offAtHome?.has(truck.id)) {');
    const { g, c, truck } = await game();
    const w = g.w;
    expect(w.cfg.labor.homeRun?.noIdleFuelOnDaysOff === true).toBe(false);
    // Days off at home (send_home at the home hub starts them, actions.ts startHomeTime).
    expect(g.act({ type: "send_home", truckId: truck.id }).ok).toBe(true);
    expect(resting(w, truck)).toBe(true);
    void c;
    // The postings to the idle fuel sink, read as they are made (the ledger's post, wrapped for the test).
    const burned: { ref: string; fd: number }[] = [];
    const post = w.ledger.post.bind(w.ledger);
    w.ledger.post = (t, from, to, fd, ref, mode) => {
      if (to === "sink:idle_fuel") burned.push({ ref, fd });
      return post(t, from, to, fd, ref, mode);
    };
    const sink = (): number => burned.filter((x) => x.ref === `idle:${truck.id}`).reduce((a, x) => a + x.fd, 0);
    const was = 0;
    const day = w.cfg.time.gameMinutesPerDay;
    const end = (dayOf(w.t, w.cfg) + 1) * day;
    while (w.t < end + 60) g.stepHour();
    await withGame(g, () => {
      console.log("P16 item 9:", { charged: sink() - was, resting: resting(w, truck), status: truck.status, cost: sitCostOf(w, truck) });
      expect(truck.status).toBe("idle");
      expect(resting(w, truck)).toBe(true);
      expect(sink() - was).toBeGreaterThan(0);
    });
    // The home-time card gives the idle card's sitting line.
    expect(src("ui", "panels", "Fleet.tsx")).toContain('t.status === "idle" && resting(w, t) && sitCostLine(w, t) ? <p class="small sitcost">');
  }, 300_000);
});

describe("10: small things", () => {
  it("(a) the first month's close by the world's calendar: before, at and after", async () => {
    const { g, c } = await game();
    const w = g.w;
    const per = w.cfg.time.daysPerMonth;
    for (const [created, close] of [[0, per], [10, per], [per - 1, per], [per, 2 * per], [per + 5, 2 * per]] as const) expect(firstMonthClose(w, { ...c, createdDay: created } as Company)).toBe(close);
    const at = (day: number, first: boolean) => {
      w.t = day * w.cfg.time.gameMinutesPerDay + 60;
      const co = { ...c, createdDay: 10, firstMonth: first ? { revenueFd: 0, loads: 0, onTime: 0, spentFd: 0, closedDay: per } : undefined } as Company;
      return milestones(w, co).find((m) => m.key === "monthClose")!;
    };
    // Before: it counts down to the books' own close (day 30 for a company begun on day 10), never to day 40.
    expect(at(20, false)).toMatchObject({ day: per, happened: false });
    // At it and after: it has happened.
    expect(at(per, true)).toMatchObject({ day: per, happened: true });
    expect(at(per + 10, true).happened).toBe(true);
    // The engine's record says so even on a clock that says otherwise.
    expect(at(per - 1, true).happened).toBe(true);
    expect(engineSrc("step.ts")).toContain("if ((day + 1) % cfg.time.daysPerMonth === 0) {");
  }, 120_000);

  it("(b) the fold counts only what it folded, with a kept line beside it", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    const l = loadFrom(g, truck, truck.hub, {});
    const entry = (round: number, x: object): DispatchLogEntry =>
      ({ kind: "bid", t: w.t, round, truckId: truck.id, loadId: l.id, order: 0, rate: 3.1, breakEven: 3.1, netFd: 0, profitFd: 50, dhMi: 0, atFloor: false, fromPlace: l.originPlace, toPlace: l.destPlace, result: "pending", ...x }) as unknown as DispatchLogEntry;
    await withGame(g, () => {
      logDispatch(w, c, entry(w.round, { result: "won" }));
      logDispatch(w, c, entry(w.round, { result: "lost", lostTo: { companyId: 1, rate: 2.9, name: "Rival Lines" } }));
      logDispatch(w, c, entry(w.round, { result: "lost" }));
      logDispatch(w, c, entry(w.round, { result: "lost" }));
      const lines = didLines(w, c);
      // Page batch P18, item 11: with a loss to a named carrier in the round, the won line gives the round's whole account.
      expect(lines[0]!.endsWith(" (4 bids this round: this one won, 2 were dropped when it did, and 1 lost to another carrier and has its own line)")).toBe(true);
      expect(lines.filter((s) => s.includes("lost to Rival Lines")).length).toBe(1);
    });
    expect(PENDING.didAlsoBid(1)).toBe(" (its bid on 1 other load was dropped when this one won)");
  }, 120_000);

  it("(c) the ⋯ with nothing in it is not drawn; Return lease's opening day on a phone", () => {
    const html = src("page.html");
    expect(html).toContain(".overflow:has(> .row:empty) { display: none; }");
    const fleet = src("ui", "panels", "Fleet.tsx");
    expect(fleet).toContain('{isPhone() && t.lease === "lessor" && returnLeaseOpens(w, t) !== null ? <p class="muted small returnopens">{returnLeaseOpens(w, t)}</p> : null}');
    expect(fleet).toContain('isPhone() ? null : <span class="muted small returnopens">{returnLeaseOpens(w, t)}</span>');
  });

  it("(d) a bid lost to a carrier that bid more says so, with the award rule", async () => {
    expect(PENDING.didLostTo("Rival Lines", "2.65", "from its home market", "2.60")).toBe(
      "lost to Rival Lines at 2.65/mi, above your 2.60: loads are awarded on rate, the carrier's record, its home market and how close its truck is, and this carrier won from its home market",
    );
    expect(PENDING.didLostTo("Rival Lines", "2.65", null, "2.60")).toBe("lost to Rival Lines at 2.65/mi, above your 2.60: loads are awarded on rate, the carrier's record, its home market and how close its truck is");
    // A lower winner: as before.
    expect(PENDING.didLostTo("Rival Lines", "2.50", "from its home market")).toBe("lost to Rival Lines at 2.50/mi from its home market");
    expect(PENDING.sitLosing(2, "Dry van", "06:00", "Los Angeles, CA", "Phoenix, AZ", "2.60", "Los Angeles → Phoenix", "Rival Lines", "2.65", null)).toContain(
      "Rival Lines won at 2.65, above your 2.60: loads are awarded on rate, the carrier's record, its home market and how close its truck is.",
    );
    const { g, c, truck } = await sitting();
    const w = g.w;
    const l = loadFrom(g, truck, truck.hub, {});
    await withGame(g, () => {
      const e = { kind: "bid", t: w.t, round: w.round, truckId: truck.id, loadId: l.id, order: 0, rate: 2.6, breakEven: 2.4, netFd: 0, profitFd: 50, dhMi: 0, atFloor: false, fromPlace: l.originPlace, toPlace: l.destPlace, result: "lost", lostTo: { companyId: 1, rate: 2.65, name: "Rival Lines", why: "home" } } as unknown as DispatchLogEntry;
      const line = didLine(w, c, e)!;
      console.log("P16 item 10(d):", line);
      expect(line).toContain("lost to Rival Lines at 2.65/mi, above your 2.60: loads are awarded on rate, the carrier's record, its home market and how close its truck is, and this carrier won ");
    });
    // The award rule (standingOrders.ts scoreBid): the rate, the reputation, the empty miles, the home edge.
    expect(engineSrc("standingOrders.ts")).toMatch(/function scoreBid/);
  }, 120_000);

  it("(e) Julia's buttons inside another card are outlined in her frame's colour", () => {
    const html = src("page.html");
    expect(html).toContain(".card .card.walk .btn, html[data-kit] .card .card.walk .btn { background: transparent; border: 2px solid var(--accent); border-image: none; color: var(--accent); }");
  });
});

describe("the producer's amendments", () => {
  it("a truck the round reads no load for is never told its dispatcher bids at that round", () => {
    const rules = "loads that end anywhere, at break-even +5% or better, up to 180 mi empty";
    expect(PENDING.insteadDaysOff(2, rules)).toBe(
      "Leave it and your dispatcher won't bid for this truck while its driver is on days off (2 days left). After that, it bids again on loads that end anywhere, at break-even +5% or better, up to 180 mi empty.",
    );
    expect(PENDING.insteadDaysOff(1, rules)).toContain("(1 day left)");
    expect(PENDING.insteadDaysOff(null, rules)).toBe(
      "Leave it and your dispatcher won't bid for this truck while its driver is on days off. After that, it bids again on loads that end anywhere, at break-even +5% or better, up to 180 mi empty.",
    );
    expect(PENDING.insteadSkip("Fri 06:00", rules)).toBe(
      "If you leave it, your dispatcher won't bid for this truck at Fri 06:00 as things stand. When it does bid, it bids on loads that end anywhere, at break-even +5% or better, up to 180 mi empty.",
    );
    const src = readFileSync(new URL("../src/limitsui.ts", import.meta.url), "utf8");
    // Page batch P18, item 8: the days off by the engine's clock where an end is set, else the days left as before.
    expect(src).toContain("return clock ? PENDING.insteadDaysOffClock(clock, rules) : PENDING.insteadDaysOff(daysOffLeft(w, t), rules);");
    expect(src).toContain("if (ans.skip !== null) return PENDING.insteadSkip(whenAt(w, ans.roundT), rules);");
  });

  it("a tab tap raises the phone's sheet and never lowers it, and a tab opened at Julia's step opens it full", () => {
    const rack = readFileSync(new URL("../src/ui/Rack.tsx", import.meta.url), "utf8");
    // Wave 8: Truck opens full too (the map folded to its strip), as Loads does.
    expect(rack).toContain('if (isPhone()) S.sheet = id === "loads" || id === "fleet" || S.sheet === "full" ? "full" : "half";');
    const walk = readFileSync(new URL("../src/ui/Walkthrough.tsx", import.meta.url), "utf8");
    expect(walk).toContain('if (step && isPhone()) setSheet("full");');
  });

  it("the month's close counts 1 day; the after-this-load days-off row's button; the sitting line once on home time", () => {
    expect(MILESTONE.monthClose.before(1)).toBe("Your first month closes in 1 day. The monthly bills come with it.");
    expect(MILESTONE.monthClose.before(4)).toBe("Your first month closes in 4 days. The monthly bills come with it.");
    expect(PENDING.afterDaysConfirmGo).toBe("Head home");
    const sits = readFileSync(new URL("../src/sitsui.ts", import.meta.url), "utf8");
    expect(sits).toContain('go: which === "work" ? PENDING.sitConfirmHomeGo : PENDING.afterDaysConfirmGo,');
    const ui = readFileSync(new URL("../src/ui/LimitsUI.tsx", import.meta.url), "utf8");
    expect(ui).toContain('const sit = t.status === "idle" && !resting(w, t) && !wallTrucks()');
  });
});

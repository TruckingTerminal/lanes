import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { dayOf, homePlan, logDispatch, logNoBid, placeLegMiles, placeOfHub, reachLimit, rentCreditFd, roundT, whySits, type Company, type DispatchLogEntry, type Load, type StandingOrder, type Truck } from "@lanes/engine";
import type { EconomyConfig } from "@lanes/config";
import { bidCeiling, bidLossFd, boardRows, ceilingShown, clearsNear, dockWaits, profitOver, rateShown, type BoardRow } from "../src/board.js";
import { DELIVERED, DOCK } from "../src/copy.js";
import { PENDING } from "../src/copy-pending.js";
import { fdFull } from "../src/format.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { didLine, didLines, insteadLine, nextMarkLine, nextThree, noBidLine, placeWithState, wouldBidOf } from "../src/limitsui.js";
import { checkIdleAlerts, todayIdleLine } from "../src/logic.js";
import { mergeCost } from "../src/moneymotion.js";
import { deliveredCash, lessorRowsOf, payLine, wholeLine } from "../src/rolling.js";
import { bidNote, bookFacts, cashTerms, handOn, leaseMinimumLine, sheetCashOf, signedFd, sitWays } from "../src/sitsui.js";
import { feed, S, todaysTicker } from "../src/state.js";
import { draftDiffers } from "../src/ui/panels/Dispatcher.js";
import { profitOfCard } from "../src/ui/panels/Rolling.js";
import { truckPlan, whenAt } from "../src/windowsui.js";
import { truckNumber } from "../src/trucknos.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P7 of the dispatcher's set, after the ninth preview: 1 the pay card's lessor rows (the whole share, and the
 * minimum's part apart); 2 a red load's cash under zero only because of the hold and the minimum, and `over` adding up;
 * 3 the log's one line for one decision; 4 to 6 the idle card's buttons and its lead; 7 words; 8 the bid box's loss is the
 * button's; 9 Today's idle line from midnight; 10 a truck on a job; 11 the form's unsaved line; 12 the lease minimum's
 * toast. Levers set in the test, not read from live.ts.
 */
type Limits = EconomyConfig["dispatcher"]["limits"];
const withCfg = (g: TestGame, f: (c: EconomyConfig) => EconomyConfig): void => {
  g.w.cfg = f(g.w.cfg);
};
const withLimits = (g: TestGame, x: Partial<Limits>): void => {
  g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, ...x } } };
};
const ALL_ON: Partial<Limits> = { enabled: true, repositionPays: true, rentCredit: { enabled: true, share: 1 }, reach: { enabled: true, perDay: 1, capMult: 2 } };
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");

async function game(seed = 4_242): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P7 Freight", "oo", "LAX")!;
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  return { g, c, truck };
}
/** The page's state on the test world, with a browser's timer and media query (toasts and the tab switch read them). */
const withGame = async <T,>(g: TestGame, run: () => T | Promise<T>): Promise<T> => {
  const g0 = globalThis as { window?: unknown; localStorage?: unknown };
  const hadWindow = "window" in g0;
  const hadStore = "localStorage" in g0;
  if (!hadWindow) g0.window = { setTimeout: () => 0, matchMedia: () => ({ matches: false }) };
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
    S.openLoad = null;
    if (!hadWindow) delete g0.window;
    if (!hadStore) delete g0.localStorage;
  }
};
/** A truck sitting with the limits on, the owner's floor at `pct` over break-even (a share) and the region at `region`. */
async function sitting(pct: number, region: number | null = null): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const x = await game();
  withLimits(x.g, ALL_ON);
  x.c.firstHandBidDay = 0;
  const keep = PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "floor" && o.kind !== "region");
  const orders: StandingOrder[] = [...keep, { kind: "floor", breakEvenPlusPct: pct }, { kind: "region", radiusMi: region }];
  expect(x.g.act({ type: "set_standing_orders", orders }).ok).toBe(true);
  return x;
}
/** A load at the truck's own town to a neighbouring market, open, at these figures (the P5 and P6 tests' shape). */
function loadAt(g: TestGame, truck: Truck, x: Partial<Load>): Load {
  const w = g.w;
  const lane = w.net.lanes.find((y) => y.origin === truck.hub && y.dest !== truck.hub)!;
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
const clearBoard = (g: TestGame): void => {
  for (const [id, l] of g.w.loads) if (l.status === "open") g.w.loads.delete(id);
};
const rowOf = (g: TestGame, c: Company, truck: Truck, l: Load): BoardRow => boardRows(g.w, c, truck, { dest: "any", maxDh: 300, query: "", id: l.id })[0]!;

describe("1: the pay card's lessor rows", () => {
  // Page batch P8, item 1: one cost row (the share past the minimum) and a note with no figure; Profit unchanged.
  it("the whole share and the minimum's part; the row counts the share past it, so Profit is unchanged", async () => {
    const { g, truck } = await sitting(0);
    const w = g.w;
    clearBoard(g);
    const l = loadAt(g, truck, { ceiling: 50, bookNow: 3 });
    const s = w.cfg.costs.npcLeaseShareOfGross;
    expect(truck.lease).not.toBe("owned");
    const gross = l.bookNow * l.miles;
    const cost = gross * 0.7;
    const before = { emptyMi: 25, depositFd: (truck.depositFd ?? 0) - 40 };
    // The whole share went to the minimum: the row counts 0 (page batch P8: shown with no sign).
    const whole = wholeLine(payLine(w, truck, l, gross, cost, before, gross * s));
    const a = lessorRowsOf(whole, true);
    expect(a.share).toBe(whole.lessor);
    expect(a.minimum).toBe(whole.lessor);
    expect(a.counted).toBe(0);
    // A part of it: the share whole, the part its own figure.
    const part = wholeLine(payLine(w, truck, l, gross, cost, before, 68.4));
    const b = lessorRowsOf(part, true);
    expect(b.share).toBe(part.lessor);
    expect(b.minimum).toBe(68);
    expect(b.counted).toBe(part.lessor - 68);
    // The rows add down to Profit as the old single row did.
    for (const x of [whole, part]) {
      const r = lessorRowsOf(x, true);
      const rows = x.load + x.detention - x.fuel - x.tolls - x.driver - x.upkeep - r.counted - x.settlement - x.draw;
      expect(rows).toBe(profitOfCard(x, true));
      // The cash sentence still adds up: Profit, plus your pay, less the hold, less that part, less any fee.
      const fee = { fd: 12.4 };
      expect(profitOfCard(x, true) + x.draw - x.held - (x.rent ?? 0) - Math.round(fee.fd)).toBe(deliveredCash(x, fee).cash);
    }
    // No part to the minimum: one row, the whole share; and with the credit not counted, the same.
    const none = wholeLine(payLine(w, truck, l, gross, cost, before));
    expect(lessorRowsOf(none, true)).toEqual({ share: none.lessor, minimum: null, counted: none.lessor });
    expect(lessorRowsOf(part, false)).toEqual({ share: part.lessor, minimum: null, counted: part.lessor });
    // The cash sentence's clause names only the money.
    expect(cashTerms(684, 225, 306, null, null, false, { share: "25%", allFd: 306 })).toBe("the profit, plus your pay 684, minus 225 held toward your own truck, still yours (see Money) and the 306 lease minimum");
    expect(PENDING.payCash("+110", null, cashTerms(684, 225, 306, null, null, false, { share: "25%", allFd: 306 }))).toBe(
      "Paid today. Cash from this load +110: the profit, plus your pay 684, minus 225 held toward your own truck, still yours (see Money) and the 306 lease minimum.",
    );
    // The load sheet's own cash note keeps its clause.
    expect(cashTerms(684, 0, 306, null)).toContain("306 to the lessor toward this week's lease minimum");
    // The rows' words.
    expect(DELIVERED.lessor("25%")).toBe("The lessor's 25%");
    // Page batch P8, item 1: the minimum's part is no longer a plus row (dispatcher-p8-page.test.ts has the new rows).
    expect("payLessorMinimumPart" in PENDING).toBe(false);
    const card = src("ui", "panels", "Rolling.tsx");
    expect(card).toContain('f("pay.lessorShare", DELIVERED.lessor(share), minus(lessorRows.share), l.load, lessorRows.counted)');
    expect(card).not.toContain("payLessorPastMinimum");
  }, 120_000);
});

describe("2: a red load whose cash is under zero, and the over clause adding up", () => {
  it("under zero only because of the hold and the minimum: one sentence, and the cash without them; under zero even without them: none", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    clearBoard(g);
    const l = loadAt(g, truck, { ceiling: 50, bookNow: 3 });
    let under = 0;
    let none = 0;
    let over = 0;
    await withGame(g, () => {
      const row0 = rowOf(g, c, truck, l);
      const minimum = Math.round(Math.min(Math.max(0, rentCreditFd(w, truck, l) ?? 0), l.bookNow * l.miles * w.cfg.costs.npcLeaseShareOfGross));
      for (const profitBook of [-1500, -900, -596, -401, -228, -120, -30, 0, 40, 300]) {
        for (const heldBook of [0, 785, 880]) {
          for (const draw of [0, 204, 1029, 1244]) {
            const row = { ...row0, profitBook, heldBook, draw };
            const x = sheetCashOf(w, c, truck, row)!;
            const profit = Math.round(profitBook);
            const held = Math.round(heldBook);
            const without = x.cash + (held >= 1 ? held : 0) + (minimum >= 1 ? minimum : 0);
            if (x.cash <= -1 && without >= 1) {
              under++;
              expect(x.under).not.toBeNull();
              expect(x.under!.startsWith("Cash is under zero only because ")).toBe(true);
              // Page batch P12, item 3: on a load red at Book now the reason stays and the "without" figure goes (the red
              // line under the sheet's Profit row says where the load leaves you).
              if (profit <= -1) expect(x.under!.endsWith("(owed with or without a load).") || x.under!.endsWith("(still yours).")).toBe(true);
              else expect(x.under!.endsWith(` it would be ${signedFd(without)}.`)).toBe(true);
              if (held >= 1) expect(x.under).toContain(`${fdFull(held)} is held toward your own truck (still yours)`);
              else expect(x.under).not.toContain("held toward");
              if (minimum >= 1) expect(x.under).toContain(`${fdFull(minimum)} goes to `);
              if (profit <= -1) expect(x.under).not.toContain("Without");
              else expect(x.under).toContain(held >= 1 && minimum >= 1 ? "Without them" : "Without it");
            } else {
              if (x.cash <= -1) none++;
              expect(x.under).toBeNull();
            }
            if (x.over) {
              over++;
              expect(profit).toBeLessThanOrEqual(-1);
              // The loss, the parts named and the cash agree: what the profit counts less what the cash takes off is the gap.
              if (held >= 1) expect(x.over).toContain(`. The cash does take off ${fdFull(held)} held toward your own truck (still yours)`);
              else expect(x.over).not.toContain("held toward");
            }
          }
        }
      }
    });
    expect(under).toBeGreaterThan(0);
    expect(none).toBeGreaterThan(0);
    expect(over).toBeGreaterThan(0);
    // The brief's words, and the figures adding up on screen: −401 + 785 + 318 = +702.
    expect(PENDING.sheetCashUnderOnly("785", "318", false, "+702")).toBe(
      "Cash is under zero only because 785 is held toward your own truck (still yours) and 318 goes to this week's lease minimum (owed with or without a load). Without them it would be +702.",
    );
    expect(-401 + 785 + 318).toBe(702);
    expect(PENDING.sheetCashUnderOnly("785", null, false, "+384")).toBe("Cash is under zero only because 785 is held toward your own truck (still yours). Without it it would be +384.");
    expect(PENDING.sheetCashUnderOnly(null, "318", true, "+20")).toBe("Cash is under zero only because 318 goes to next week's lease minimum (owed with or without a load). Without it it would be +20.");
    // QA's row 15: the 880 held is named, so the loss, the parts and the cash agree: −228 + 109 + 1,029 − 880 = +30.
    expect(PENDING.sheetCashOverLoss("+30", [PENDING.sheetCashOverAside("109", "run"), PENDING.sheetCashOverPay("1,029")], "228", [PENDING.sheetCashOverHeld("880")])).toBe(
      "The trip loses 228, but your cash still comes out +30. That's because the profit counts the 109 set aside for the empty run after this load and your pay 1,029 as costs and the cash doesn't. The cash does take off 880 held toward your own truck (still yours).",
    );
    expect(-228 + 109 + 1029 - 880).toBe(30);
    expect(PENDING.sheetCashOverMinimum("318", false)).toBe("318 to this week's lease minimum (owed with or without a load)");
    expect(PENDING.sheetCashOverFee("40", "quick")).toBe("40 for quick pay");
    // Drawn in the same place as `over`.
    expect(src("ui", "panels", "Board.tsx")).toContain("{cash.over ? ` ${cash.over}` : \"\"}{cash.under ? ` ${cash.under}` : \"\"}");
    // Julia's board line: the one sentence added after what red means, nothing else changed.
    const julia = PENDING.iuliiaBoardChip(true, true);
    // Page batch P13, the producer's review: the "ahead" sentence went; the red load's cash is its sheet's.
    expect(julia).toContain("no matter how good the rate looks. A red load can still put cash in your hand, since you still get your pay. Its sheet shows what it does to your cash. A gray chip");
    expect(julia.replace(" A red load can still put cash in your hand, since you still get your pay. Its sheet shows what it does to your cash.", "")).toBe(
      "The chip on each load is the number that matters: its profit at the posted rate, after every cost of hauling it, the lessor's share and your pay as the driver included. Your pay is the small figure under the chip, and you get it either way. Green means the load covers all of that. Red means the company comes up short after paying you, no matter how good the rate looks. A gray chip tells you why you can't take that load yet.",
    );
  }, 120_000);
});

describe("8: the bid box's loss is the button's", () => {
  it("under break-even the note's loss is the bid's profit at the rate, never the shortfall a mile times the miles", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    clearBoard(g);
    const l = loadAt(g, truck, { ceiling: 50, bookNow: 3 });
    await withGame(g, () => {
      const row = rowOf(g, c, truck, l);
      let older = 0;
      for (const k of [0.5, 0.7, 0.9, 0.97]) {
        const rate = Math.round(row.be * k * 100) / 100;
        const loss = bidLossFd(w, truck, rate, row.be, l);
        // The button's figure: profitOver at the rate (Board.tsx bidProfit).
        expect(loss).toBeCloseTo(-profitOver(w, truck, rate, row.be, l.miles, l), 9);
        expect(loss).toBeGreaterThan(0);
        // On a leased truck the old shortfall a mile times the miles overstates it (the lessor's share falls with the rate).
        if ((row.be - rate) * l.miles > loss + 1) older++;
      }
      expect(older).toBeGreaterThan(0);
    });
    const sheet = src("ui", "panels", "Board.tsx");
    expect(sheet).toContain("PENDING.bidUnderBreakEven(money(bidProfit))");
    expect(sheet).toContain("BIDRAIL.bid(liveBid.toFixed(2), signed(bidProfit))");
    expect(sheet).not.toContain("(r.be - liveBid) * l.miles");
    expect(src("ui", "panels", "Loads.tsx")).toContain("PENDING.bidUnderBreakEven(fdFull(bidLossFd(w, truck, rate, r.be, l)))");
  }, 120_000);
});

describe("9: Today's idle line shows whenever the truck is idle, from a day with no load", () => {
  it("after midnight, before the clock reads another whole day, the line is written afresh and Today shows it", async () => {
    const { g, truck } = await sitting(0);
    const w = g.w;
    const day = w.cfg.time.gameMinutesPerDay;
    await withGame(g, () => {
      // A day's 15:00, a day and an hour with no load: the line.
      const d0 = (Math.floor(w.t / day) + 2) * day;
      w.t = d0 + 15 * 60;
      truck.idleSinceT = w.t - 25 * 60;
      truck.idleRounds = 2;
      // Page batch P9, item 6: a truck with its own card on the Truck tab has no Today line (the card's title is its one
      // line), so the rule is tested on a truck with no card of its own: no driver.
      const driver = truck.driverId;
      truck.driverId = 0;
      checkIdleAlerts();
      const key = `idle:${truck.id}`;
      expect(todaysTicker(g as never).some((x) => x.key === key)).toBe(true);
      // The next day's 04:00 and 07:00 (1 d 14 h, 1 d 17 h): the clock still reads one whole day; before, Today had no line.
      for (const hh of [4, 7]) {
        w.t = d0 + day + hh * 60;
        checkIdleAlerts();
        const today = todaysTicker(g as never).filter((x) => x.key === key);
        expect(today.length).toBe(1);
        expect(today[0]!.text).toBe(todayIdleLine(truck));
      }
      // A line gone from the feed (it keeps 30) is written again too.
      feed(g as never).ticker.splice(0, feed(g as never).ticker.length);
      checkIdleAlerts();
      expect(todaysTicker(g as never).some((x) => x.key === key)).toBe(true);
      // Under a day with no load: no line.
      truck.idleSinceT = w.t - 10 * 60;
      checkIdleAlerts();
      expect(feed(g as never).ticker.some((x) => x.key === key)).toBe(false);
      // With its driver back, a day with no load: its own card, and no Today line.
      truck.driverId = driver;
      truck.idleSinceT = w.t - 25 * 60;
      checkIdleAlerts();
      expect(feed(g as never).ticker.some((x) => x.key === key)).toBe(false);
    });
    expect(src("logic.tsx")).toContain("const stale = limits && keyedBefore(g, `idle:${t.id}`,");
  }, 120_000);
});

describe("3: the log, one line for one decision", () => {
  it("a round's no-bid line hides that round's passes for the truck; a pass says what it would have bid; a ceiling the sheet's way; a no-bid line reads the same from its round on", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    clearBoard(g);
    const no = truckNumber(w, truck);
    const [a, b] = [placeOfHub(1), placeOfHub(2)];
    const lane = `${placeWithState(w, a)} → ${placeWithState(w, b)}`;
    const p = { rate: 2.64, breakEven: 2.5, netFd: -30, fromPlace: a, toPlace: b };
    await withGame(g, () => {
      // (a) A pass over the floor and the round's no-bid line for the same truck: the no-bid line alone.
      logDispatch(w, c, { kind: "passed", t: w.t, round: w.round, truckId: truck.id, loadId: 9_999_999, limit: "floor", floorRate: 2.81, ...p });
      logNoBid(w, c, truck, { cause: "floor", loads: 1, n: 1, loadId: 9_999_999, mostRate: 2.7099, floorRate: 2.81, fromPlace: a, toPlace: b });
      let lines = didLines(w, c);
      expect(lines.filter((x) => x.includes(lane))).toHaveLength(1);
      expect(lines[0]).toBe(PENDING.didNoBid(whenAt(w, w.t), no, PENDING.didNoBidFloorAt(lane, "2.70", "2.81")));
      // (c) The ceiling the sheet's way: 2.7099 reads 2.70, as "Ceiling 2.70/mi" would, never 2.71.
      expect(lines[0]).toContain("pays at most 2.70/mi, under your floor of 2.81/mi");
      expect(ceilingShown(4.0899)).toBe("4.08");
      expect(ceilingShown(4.08)).toBe("4.08");
      expect(bidCeiling({ ceiling: 4.0899 } as Load).toFixed(2)).toBe(ceilingShown(4.0899));
      expect(nextMarkLine(w, c, { kind: "floor", rate: 4.0899, floor: 4.39, most: true })).toContain("4.08");
      // A tender refused in the same round is its own decision and stays.
      logDispatch(w, c, { kind: "passed", via: "tender", t: w.t, round: w.round, truckId: truck.id, loadId: 9_999_998, limit: "floor", floorRate: 2.81, ...p });
      lines = didLines(w, c);
      expect(lines.some((x) => x.includes("passed the tender"))).toBe(true);
      // (b) A pass in a round the truck bid in shows, in words that say what it would have bid, not the most it could.
      w.t += 12 * 60;
      w.round += 2;
      logDispatch(w, c, { kind: "bid", t: w.t, round: w.round, truckId: truck.id, loadId: 9_999_997, order: 0, atFloor: false, result: "pending", ...p, rate: 3.1 });
      logDispatch(w, c, { kind: "passed", t: w.t, round: w.round, truckId: truck.id, loadId: 9_999_996, limit: "floor", floorRate: 2.81, ...p });
      lines = didLines(w, c);
      expect(lines).toContain(PENDING.didPassedFloor(whenAt(w, w.t), no, lane, "2.64", "2.81"));
      expect(PENDING.didPassedFloor("Thu 18:00", 1, "A → B", "2.64", "2.81")).toBe("Thu 18:00 · Truck 1 passed A → B: it would have bid 2.64 a mile, under your floor of 2.81");
    });
    expect(src("limitsui.ts")).toContain("if (e.kind === \"passed\" && e.via !== \"tender\" && noBidRound.has(`${e.truckId}:${e.round}`)) continue;");
  }, 120_000);

  it("(d) a no-bid line's held-for-locals clause stays once the truck's answer changes (the owner booked by hand, the load went)", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    clearBoard(g);
    const no = truckNumber(w, truck);
    await withGame(g, () => {
      w.t += 6 * 60;
      w.round++;
      const l = loadAt(g, truck, { localUntilRound: w.round + 1, ceiling: 50, bookNow: 40 });
      logNoBid(w, c, truck, { cause: "notDispatchers", loads: 1, n: 1, which: [{ why: "local", n: 1 }] });
      const line = () => didLines(w, c).find((x) => x.includes(`Truck ${no}: no bid.`));
      // Page batch P17, item 8(b): an entry without the load it names, no time. Page batch P19, item 3: the load and when it
      // opens are the entry's own (dispatcher.limits.record, NamedLoad), the same from then on.
      expect(line()).toBe(PENDING.didNoBid(whenAt(w, w.t), no, PENDING.didNoBidNotYours([PENDING.didNoBidWhich("local", 1)], null)));
      const opensT = roundT(w, l.localUntilRound + 1);
      logNoBid(w, c, truck, { cause: "notDispatchers", loads: 1, n: 1, which: [{ why: "local", n: 1 }] }, { named: { loadId: l.id, fromPlace: l.originPlace, toPlace: l.destPlace, opensT } });
      const said = PENDING.didNoBid(whenAt(w, w.t), no, PENDING.didNoBidNotYours([PENDING.didNoBidWhich("local", 1)], null) + PENDING.didNoBidOpens(`${placeWithState(w, l.originPlace)} → ${placeWithState(w, l.destPlace)}`, whenAt(w, opensT)));
      expect(line()).toBe(said);
      // The load leaves the truck's reach (booked by hand elsewhere, or gone): the answer no longer holds it.
      w.loads.delete(l.id);
      w.t += 1;
      expect(line()).toBe(said);
      truck.status = "toPickup";
      w.t += 1;
      expect(line()).toBe(said);
      truck.status = "idle";
    });
    expect(src("limitsui.ts")).not.toContain("localOpensT(");
    void noBidLine;
  }, 120_000);
});

describe("4 and 6: the idle card's Book now and Bid by hand buttons each carry a second line", () => {
  // Page batch P19, item 2: with dispatcher.limits.readyAheadDays 1 (the live levers) an idle truck also reads the loads ready
  // tomorrow; these tests read a load the owner may book now, so only the loads ready today stay on the board.
  const readyToday = (g: TestGame): void => {
    const w = g.w;
    for (const [id, x] of w.loads) if (x.status === "open" && x.readyT !== undefined && dayOf(x.readyT, w.cfg) > dayOf(w.t, w.cfg)) w.loads.delete(id);
  };
  it("Book now: the empty miles to the pickup and the sheet's cash, one short line", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    readyToday(g);
    const l = whySits(w, truck).load!;
    l.ceiling = 50;
    l.bookNow = 40;
    for (const [id, x] of w.loads) if (x.status === "open" && id !== l.id) w.loads.delete(id);
    c.orders = [...c.orders];
    truck.idleSinceT = w.t - 30 * 60;
    await withGame(g, () => {
      const row = handOn(w, c, truck)!.row;
      const way = sitWays(w, c, truck)[0]!;
      expect(way.kind).toBe("book");
      if (way.kind !== "book") return;
      // Page batch P12, item 5: the line speaks in profit (the button carries it): the empty miles (and the ready time of a
      // load ready later), no cash; the load sheet keeps its cash line.
      expect(sheetCashOf(w, c, truck, row)).not.toBeNull();
      expect(way.facts).toBe(`${fdFull(Math.round(row.dh))} mi empty`);
      expect(way.facts).toBe(bookFacts(w, c, truck, row));
      // One line at 375 wide: well under 40 characters.
      expect(way.facts!.length).toBeLessThan(40);
    });
    expect(PENDING.sitBookFacts("386", "+298")).toBe("386 mi empty · cash ≈ +298");
    const ui = src("ui", "SitsUI.tsx");
    expect(ui).toContain("{x.facts ? <small class=\"btnnote\">{x.facts}</small> : null}");
  }, 120_000);

  it("Bid by hand: where bids clear and the break-even, from the load's board row; none without a row", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    readyToday(g);
    const l = whySits(w, truck).load!;
    l.ceiling = 50;
    l.bookNow = 0.5;
    for (const [id, x] of w.loads) if (x.status === "open" && id !== l.id) w.loads.delete(id);
    c.orders = [...c.orders];
    truck.idleSinceT = w.t - 30 * 60;
    await withGame(g, () => {
      const way = sitWays(w, c, truck)[0]!;
      expect(way.kind).toBe("bid");
      if (way.kind !== "bid") return;
      const row = rowOf(g, c, truck, l);
      expect(way.note).toBe(PENDING.sitBidNote(rateShown(l, clearsNear(w, l)), row.be.toFixed(2)));
      expect(way.note).toMatch(/^Bids clear near \d+\.\d\d; break-even \d+\.\d\d\.$/);
      // A load the board holds no row for: no second line.
      expect(bidNote(w, c, truck, 9_999_999)).toBeNull();
    });
    expect(PENDING.sitBidNote("3.09", "3.72")).toBe("Bids clear near 3.09; break-even 3.72.");
    expect(src("ui", "SitsUI.tsx")).toContain("{x.note ? <small class=\"btnnote\">{x.note}</small> : null}");
  }, 120_000);
});

describe("5: the idle card leads with the next round, the later load second", () => {
  it("the drafts", () => {
    expect(PENDING.sitLaterLead("Venice, FL", "Chicago, IL", "Mon 07:00", "18:00")).toBe(
      "As things stand, there's nothing your dispatcher would bid on at 18:00. Venice, FL → Chicago, IL is ready Mon 07:00. It bids on that one then, and on anything that turns up sooner.",
    );
    expect(PENDING.sitNothingLater("dry van", "293", 1, "Mon 07:00", "18:00")).toBe(
      "Right now, there's no dry van load within 293 mi that your dispatcher would bid on at 18:00. 1 load it would take is ready Mon 07:00. It bids on that one then, and on anything that turns up sooner.",
    );
    const sits = src("sitsui.ts");
    expect(sits).toContain("cardRoundHH(w, c, t, roundAt), readyAheadDaysOf(w, c)) + tail;");
    expect(sits).toContain("laterLead(w, c, t, cardRoundHH(w, c, t, roundAt))");
  });
});

describe("7: words", () => {
  it("the either week says as planned; the reach lines never say as you set it; the receiver line says whose time, from the truck's plan", async () => {
    expect(PENDING.cashMinimum("120", "either")).toBe("120 to the lessor toward this week's lease minimum (next week's if it delivers after Sunday, as planned)");
    expect(PENDING.reachNoLoad("180", "180", "growing", "800", null, 24)).toBe("Looking 180 mi out for a load. That's the 180 mi in your dispatcher's rules, plus 180 mi for each day with no load after the first, added by the hour, up to 800 mi.");
    expect(PENDING.reachNoLoad("180", "180", "soon", "800", null, 24)).not.toContain("as you set it");
    expect(PENDING.reachNoLoad("800", "800", "never", "800", null, 24, "800")).not.toContain("as you set it");
    expect(PENDING.reachNoLoad("800", "180", "widest", "800", null, 24)).not.toContain("as you set it");
    expect(PENDING.nextReachWidened("180")).toBe("180 mi in your dispatcher's rules, widened while it sits");
    expect(PENDING.limitsFloorYours(5)).toBe("+5% as you set it");
    expect(DOCK.delivery("Mon Jan 15 07:00", 31, "Sat Jan 13 23:28")).toBe("Arrives Sat Jan 13 23:28; receiver opens Mon Jan 15 07:00 · about 31 h waiting");
    // The receiver's line reads the arrival it is given (the truck line's, from the truck's own plan).
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    withCfg(g, (x) => ({ ...x, windows: { ...x.windows!, enabled: true } }));
    const w = g.w;
    const day = w.cfg.time.gameMinutesPerDay;
    const rows = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).filter((r) => !r.block).slice(0, 10);
    let read = 0;
    for (const r of rows) {
      for (let k = 1; k <= 7; k++) {
        const at = (Math.floor(w.t / day) + k) * day + 2 * 60;
        const d = dockWaits(w, truck, r.l, r.dh, at);
        if (!d.delivery) continue;
        read++;
        expect(d.delivery.arriveT).toBe(at);
        expect(d.delivery.openT - at).toBe(d.delivery.waitMin);
      }
      const plan = truckPlan(w, truck, r.l);
      if (plan) {
        const d = dockWaits(w, truck, r.l, r.dh, plan.deliverT);
        if (d.delivery) expect(d.delivery.arriveT).toBe(plan.deliverT);
      }
    }
    expect(read).toBeGreaterThan(0);
    expect(src("ui", "ProfitChip.tsx")).toContain("const d = dockWaits(w, t, l, dh, truckPlan(w, t, l)?.deliverT);");
  }, 120_000);
});

describe("10: a truck on a job reads the engine's answer for the load after this one", () => {
  // Page batch P16, item 1: jobLine (nextJobBids) is gone; a truck on a job reads the engine's answer as an idle truck's
  // line does, and an answer not yet planned (notFree) says so with when it starts (dispatcher-p16-page).
  it("wouldBidOf answers for a truck on a job; the line is its reading when it reads the truck, and says when it starts when it doesn't", async () => {
    const { g, c, truck } = await sitting(0);
    withCfg(g, (x) => ({ ...x, windows: { ...x.windows!, enabled: true } }));
    const w = g.w;
    const first = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" })
      .filter((r) => !r.block)
      .sort((x, y) => x.l.miles + x.dh - (y.l.miles + y.dh))[0]!;
    expect(g.act({ type: "book_load", truckId: truck.id, loadId: first.l.id })).toEqual({ ok: true });
    let read = 0;
    let planned = 0;
    let notFree = 0;
    await withGame(g, () => {
      for (let h = 0; h < 72 && truck.status !== "idle"; h++) {
        if (truck.nextLoadId === undefined) {
          const ans = wouldBidOf(w, c, truck);
          expect(ans).not.toBeNull();
          read++;
          const line = insteadLine(w, c, truck);
          if (ans!.skip === null) {
            planned++;
            expect(line).toContain("as things stand");
            expect(line).toContain(whenAt(w, ans!.roundT));
            expect(line).toMatch(/once it(?: is|'s) empty\.$|once it(?: is|'s) empty\. /);
          } else if (ans!.skip === "notFree") {
            notFree++;
            { expect(line.startsWith("The truck is free about ")).toBe(true); expect(line).toContain("Leave it and"); }
          }
          expect(line).not.toContain("nothing your dispatcher would bid on");
        }
        g.stepHour();
      }
    });
    expect(read).toBeGreaterThan(0);
    // A truck planned one load ahead (windows.ts dispatchPlan: free within planAheadHoursHuman): the engine reads it.
    expect(planned).toBeGreaterThan(0);
    expect("nextJobNone" in PENDING).toBe(false);
    expect("nextJobBids" in PENDING).toBe(false);
    void notFree;
  }, 300_000);
});

describe("11: the form's unsaved line shows only while the form differs from what is saved", () => {
  it("a field put back to its saved value reads as saved", () => {
    const base = { "o-dh": "180", "o-region": "any", "o-pct": "0", "o-cheapout": false };
    expect(draftDiffers(undefined, base)).toBe(false);
    expect(draftDiffers({ "o-dh": "200" }, base)).toBe(true);
    expect(draftDiffers({ "o-dh": "180" }, base)).toBe(false);
    expect(draftDiffers({ "o-dh": "180.0" }, base)).toBe(false);
    expect(draftDiffers({ "o-region": "300" }, base)).toBe(true);
    expect(draftDiffers({ "o-region": "any" }, base)).toBe(false);
    expect(draftDiffers({ "o-cheapout": true }, base)).toBe(true);
    expect(draftDiffers({ "o-cheapout": false, "o-dh": "180" }, base)).toBe(false);
    expect(draftDiffers({ "o-dh": "" }, base)).toBe(true);
    const panel = src("ui", "panels", "Dispatcher.tsx");
    expect(panel).toContain("{draftDiffers(draft, base) ? <p class=\"small warn dispatcherunsaved\">");
    expect(panel).toContain("if (fresh || was !== draftDiffers(draftOf(c.id), base)) redraw((n) => n + 1);");
    expect(panel).toContain("base[\"o-region\"] = f0.region === null ? \"any\" : String(f0.region);");
  });
});

describe("12: the lease minimum's chip gives Today's figure", () => {
  it("each cost in whole FD as it comes: a chip of one cost is its line's figure", async () => {
    const { g, c, truck } = await game();
    const w = g.w;
    for (const taken of [318.4, 318.49, 318.5, 319.2]) {
      const chip = mergeCost(null, taken, "lease", 0);
      const today = leaseMinimumLine(w, { truckId: truck.id, minimumFd: taken, paidFd: 0, takenFd: taken, companyId: c.id });
      // Page batch P16, item 5: the figure that came out of cash, as the chip gives it.
      expect(today).toContain(`so ${fdFull(chip.fd)} came out of cash`);
      expect(fdFull(Math.round(chip.fd))).toBe(fdFull(Math.round(taken)));
    }
    // Merged, the figures add as their rows read.
    const two = mergeCost(mergeCost(null, 318.4, "lease", 0), 41.4, "fee", 10);
    expect(two).toMatchObject({ fd: 359, n: 2 });
  }, 120_000);
});

describe("the Next load card's times are the truck's own plan (the producer's amendment after the tenth preview)", () => {
  it("each card's arrival and loading time are truckPlan's, as the load sheet's truck line gives them", async () => {
    const { g, c, truck } = await sitting(0);
    withCfg(g, (x) => ({ ...x, windows: { ...x.windows!, enabled: true } }));
    const w = g.w;
    let cards = 0;
    await withGame(g, () => {
      for (let h = 0; h < 96; h++) {
        for (const x of nextThree(w, c, truck)) {
          const plan = truckPlan(w, truck, x.row.l);
          expect(plan).not.toBeNull();
          expect(x.pickupT).toBe(plan!.pickupT);
          expect(x.loadT).toBe(plan!.loadT ?? plan!.pickupT);
          cards++;
        }
        g.stepHour();
      }
    });
    expect(cards).toBeGreaterThan(0);
    expect(src("limitsui.ts")).toContain("const run = truckPlan(w, truck, row.l, reach) ?? reach;");
  }, 300_000);
});

describe("the producer's amendments after the eleventh preview", () => {
  it("a won bid's line keeps the owner's figure it was first read against when the figure is set anew", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    await withGame(g, () => {
      const [a, b] = [placeOfHub(1), placeOfHub(2)];
      const own = reachLimit(w, c, truck)!.ownerMi;
      const base = { kind: "bid", round: w.round, truckId: truck.id, order: 0, atFloor: false, result: "won", rate: 2.5, breakEven: 2, netFd: 100, profitFd: 100, fromPlace: a, toPlace: b } as const;
      // Page batch P19, item 3: the owner's figure the entry kept (dispatcher.limits.record, Judged.ownerMi).
      const far = { ...base, t: w.t, loadId: 9001, dhMi: own + 40, ownerMi: own, noLoadHours: 0 } as unknown as DispatchLogEntry;
      const near = { ...base, t: w.t, loadId: 9002, dhMi: own - 30, ownerMi: own, noLoadHours: 0 } as unknown as DispatchLogEntry;
      logDispatch(w, c, far);
      logDispatch(w, c, near);
      const lineOf = (e: DispatchLogEntry): string => didLine(w, c, e) ?? "";
      expect(lineOf(far)).toContain(`(past your ${fdFull(own)} mi`);
      expect(lineOf(near)).not.toContain("past your");
      const [far0, near0] = [lineOf(far), lineOf(near)];
      const tight = c.orders.map((o) => (o.kind === "bid" ? { ...o, maxDeadheadMi: 30 } : o));
      expect(g.act({ type: "set_standing_orders", orders: tight }).ok).toBe(true);
      expect(reachLimit(w, c, truck)!.ownerMi).toBe(30);
      // Both lines read as they did.
      expect(lineOf(far)).toBe(far0);
      expect(lineOf(near)).toBe(near0);
      // A bid recorded under the new figure reads against it.
      const next = { ...base, t: w.t, loadId: 9003, dhMi: own - 30, ownerMi: 30, noLoadHours: 0 } as unknown as DispatchLogEntry;
      logDispatch(w, c, next);
      expect(lineOf(next)).toContain("(past your 30 mi");
    });
  }, 120_000);

  it("a truck whose driver is due home: the rules line says loads nearer home, as the idle card does", async () => {
    const { g, c, truck } = await sitting(0);
    withCfg(g, (x) => ({ ...x, labor: { ...x.labor, dueHomePlan: { enabled: true, leadDays: 5 } } }));
    const w = g.w;
    await withGame(g, () => {
      expect(truck.driverId).toBeGreaterThan(0);
      const d = w.staff[truck.driverId - 1]!;
      // The home rule as a new company has it (game.ts DEFAULT_ORDERS): head for home after 21 days.
      const hm = { kind: "homeTime", afterDays: 21, restDays: 5 } as const;
      expect(g.act({ type: "set_standing_orders", orders: [...c.orders.filter((o) => o.kind !== "homeTime"), hm] }).ok).toBe(true);
      d.awayDays = 1;
      expect(homePlan(w, c, truck, { at: truck, startT: w.t }).homewardOnly).toBe(false);
      expect(insteadLine(w, c, truck)).toContain("on loads that end anywhere,");
      d.awayDays = hm.afterDays - 4;
      expect(homePlan(w, c, truck, { at: truck, startT: w.t }).homewardOnly).toBe(true);
      const line = insteadLine(w, c, truck);
      // Page batch P20, item 8: in the lead days with labor.homeRun.leadNoFarther, the engine takes loads that end inside
      // the home radius or no farther from home than where the truck is free (standingOrders.ts homePlan noFarther).
      const lead = homePlan(w, c, truck, { at: truck, startT: w.t }).noFarther === true;
      expect(lead).toBe(w.cfg.labor.homeRun?.leadNoFarther === true);
      expect(line).toContain(lead ? `mi of ${w.net.hubs[c.homeHub]!.name}` : "on loads that end nearer home (the driver is due home),");
      if (lead) expect(line).toContain("or no farther from it than where the truck is free (the driver is due home soon),");
      expect(line).not.toContain("anywhere");
      // Off: the old words.
      withCfg(g, (x) => ({ ...x, labor: { ...x.labor, homeRun: x.labor.homeRun ? { ...x.labor.homeRun, leadNoFarther: false } : x.labor.homeRun } }));
      expect(homePlan(w, c, truck, { at: truck, startT: w.t }).noFarther ?? false).toBe(false);
      expect(insteadLine(w, c, truck)).toContain("on loads that end nearer home (the driver is due home),");
    });
  }, 120_000);
});

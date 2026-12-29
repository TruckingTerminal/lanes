import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { bookLoad, companyAccount, dayOf, dispatcherWouldBid, dispatchLogWithNoBids, freeOf, hubMiles, logDispatch, logNoBid, mayTakeWhy, nextRoundT, placeLegMiles, placeOfHub, reachLimit, roundT, Run, type Company, type DispatchLogEntry, type Load, type NoBidEntry, type StandingOrder, type Truck } from "@lanes/engine";
import type { EconomyConfig } from "@lanes/config";
import { boardRows, localClosesFirst, localOpensWords, type BoardRow } from "../src/board.js";
import { WALL } from "../src/copy.js";
import { PENDING } from "../src/copy-pending.js";
import { FLOOR_MAX_PCT, formOf, ordersFrom } from "../src/dispatcherform.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { sitCostOf } from "../src/ledger.js";
import { didLine, didLines, forgetShown, insteadLine, nextBidOf, nextThree, noBidLine, placeWithState, slotTakenLine, usualShown, type NextCard } from "../src/limitsui.js";
import { fdFull, hoursLabel } from "../src/format.js";
import { dayDrivenMin, ticketWithPointer } from "../src/rolling.js";
import { queuedJob } from "../src/sitsui.js";
import { S } from "../src/state.js";
import { truckNumber } from "../src/trucknos.js";
import { stopRunsTap } from "../src/ui/LimitsUI.js";
import { monthBridge } from "../src/ui/MonthReport.js";
import { savedToast } from "../src/ui/panels/Dispatcher.js";
import { orderedLine } from "../src/ui/panels/Fleet.js";
import { stepArrives } from "../src/ui/Walkthrough.js";
import { stepText, walkSteps } from "../src/walkthrough.js";
import { nowNext, whenAt } from "../src/windowsui.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P17 of the dispatcher's set (2026-12-11): 1 what "Leave it" promises against what the round can then do; 2 the
 * not-yet-planned line; 3 Julia's step raises the phone's sheet; 4 the shoulder ticket's pointer; 5 days off ordered on the
 * truck card; 6 one line for what sitting costs; 7 the month's lessor row; 8 the round with no line, and 8(b) a log line
 * that reads the same; 9 lanes with states; 10 shorter paragraphs; 12 "Stop empty runs" asks first; 13 the floor's bound
 * and the day's hours. Levers set in the test, not read from live.ts.
 */
type Limits = EconomyConfig["dispatcher"]["limits"];
const withLimits = (g: TestGame, x: Partial<Limits>): void => {
  g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, ...x } } };
};
const fresh = (g: TestGame): void => {
  g.w.cfg = { ...g.w.cfg };
};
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

async function game(seed = 7_171): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P17 Freight", "oo", "LAX")!;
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
function biddable(g: TestGame, c: Company, truck: Truck, nth: number, over = 1.6): Load {
  const l = loadFrom(g, truck, truck.hub, { bookNow: 29, ceiling: 30 }, nth);
  const be = rowOf(g, c, truck, l).be;
  l.bookNow = Math.round(be * 0.97 * 100) / 100;
  l.ceiling = Math.round(be * over * 100) / 100;
  l.spotShipperRate = l.shipperRate = l.ceiling * 1.2;
  return l;
}
/** The card a Leave-it line stands under, with the dispatcher's own bid on it (nextBidOf). */
const bidCard = (g: TestGame, c: Company, truck: Truck, l: Load): NextCard => {
  const row = rowOf(g, c, truck, l);
  return { row, bid: nextBidOf(g.w, c, truck, row), mark: null } as unknown as NextCard;
};
/** A company the truck's town is far from: not local to it (contracts.ts isLocal), so a locals-first hold binds it. */
const awayFromHome = (g: TestGame, c: Company, truck: Truck): void => {
  c.homeHub = g.w.net.hubs.map((_, i) => i).find((h) => hubMiles(g.w, truck.hub, h) > 1_200)!;
};
const otherCarrier = (g: TestGame, c: Company): Company => g.w.companies.find((x) => x.id !== c.id && x.role === "carrier" && (g.w.trucksByCompany.get(x.id) ?? []).length > 0)!;
/** Steps to the next round, the hour hooks running (TestGame.stepHour, books.ts booksAfterHour). */
const toRound = (g: TestGame): number => {
  const r0 = g.w.round;
  for (let i = 0; i < 13 && g.w.round === r0; i++) g.stepHour();
  return g.w.round;
};
const RULES = "loads that end anywhere, at break-even +5% or better, up to 180 mi empty";
const LONG_RULES = "loads that end within 1,000 mi of Oklahoma City, OK, or nearer home, at break-even +15% or better, up to 180 mi empty";

describe("1(a): what the round can do with a load the answer named", () => {
  it("a load another carrier books between the reading and the round gets no bid; the page's log line says what became of it", async () => {
    const { g, c, truck } = await sitting();
    await withGame(g, () => {
      clearBoard(g);
      const l = biddable(g, c, truck, 0);
      fresh(g);
      const card = bidCard(g, c, truck, l);
      expect(card.bid).not.toBeNull();
      expect(insteadLine(g.w, c, truck, card)).toContain("It's the only load it bids on at");
      const other = otherCarrier(g, c);
      const ot = g.w.trucksByCompany.get(other.id)![0]!;
      if (bookLoad(g.w, other, ot, l, 0, false) !== null) {
        l.status = "assigned";
        l.carrierId = other.id;
      }
      // What is left of the load for the page to read: booked, to the other carrier, still in w.loads until delivered.
      expect(l.status).not.toBe("open");
      expect(l.carrierId).toBe(other.id);
      const round = toRound(g);
      const log = dispatchLogWithNoBids(g.w, c.id);
      expect(log.some((e) => e.kind === "bid" && e.loadId === l.id)).toBe(false);
      expect(log.some((e) => e.kind === "noBid" && e.round === round && e.truckId === truck.id)).toBe(true);
      const lane = `${placeWithState(g.w, l.originPlace)} → ${placeWithState(g.w, l.destPlace)}`;
      expect(didLines(g.w, c).join("\n")).toContain(`The load it was going to bid on, ${lane}, was booked by another carrier before the round.`);
    });
  });

  it("a first-call load with a locals-first hold to return to: the answer holds no bid on it (not even off the board), and the round places none", async () => {
    const { g, c, truck } = await sitting();
    await withGame(g, () => {
      clearBoard(g);
      awayFromHome(g, c, truck);
      const l = biddable(g, c, truck, 0);
      const other = otherCarrier(g, c);
      const hold = g.w.round + 3;
      l.firstCall = { companyId: other.id, round: g.w.round + 1, localUntil: hold, state: "open" };
      l.tenderedTo = other.id;
      l.tenderUntil = nextRoundT(g.w);
      l.localUntilRound = 0;
      fresh(g);
      const raw = dispatcherWouldBid(g.w, c, truck)!;
      expect(raw.bids.some((b) => b.loadId === l.id)).toBe(false);
      const round = toRound(g);
      expect(dispatchLogWithNoBids(g.w, c.id).some((e) => e.kind === "bid" && e.loadId === l.id && e.round === round)).toBe(false);
      // Declined at the round's end (standing.ts declineFirstCall): back to its hold, a round later, and read so after.
      expect(l.firstCall!.state).toBe("declined");
      expect(l.localUntilRound).toBe(hold + 1);
      if (l.status === "open") expect(mayTakeWhy(g.w, c, l)).toBe("local");
    });
  });
});

describe("1(c): every form that names a bid says both ways it can come to nothing", () => {
  const top = { lane: "Columbus, GA → Edwardsville, IL", rate: "2.21", profit: "+14" };
  it("the forms, each no longer than before", () => {
    const only = PENDING.insteadAlsoBids("Sat 06:00", 0, 0, null);
    expect(only).toBe("It's the only load it bids on at Sat 06:00. Another carrier could book it first, or the bid could lose. Either way, the truck sits.");
    expect(lines44(only)).toBeLessThanOrEqual(3);
    // Page batch P22, item 1: the limits go where they run the line past six lines, then the caution shortens.
    const several = PENDING.insteadAlsoBids("Sat 18:00", 10, 10, top, "job");
    expect(several).toBe(
      "Your dispatcher also bids at Sat 18:00 on 10 other loads. The best one makes about +14 (Columbus, GA → Edwardsville, IL at 2.21/mi). It'll win one at most, maybe none.",
    );
    expect(lines44(several)).toBeLessThanOrEqual(7);
    // Page batch P22, item 1: the limits go where they run the line past six lines, then the caution shortens.
    const one = PENDING.insteadOtherBids("Sun 18:00", 1, 1, top, RULES, "job");
    expect(one).toBe(
      "Leave it and your dispatcher bids at Sun 18:00 on 1 other load, not this one: Columbus, GA → Edwardsville, IL at 2.21/mi, about +14 if it wins. Another carrier could book it first, or the bid could lose. Either way, the truck sits once it's empty.",
    );
    expect(lines44(one)).toBeLessThanOrEqual(8);
    // Page batch P22, item 1: the limits go where they run the line past six lines, then the caution shortens.
    const three = PENDING.insteadOtherBids("Sun 18:00", 3, 3, top, RULES, "idle");
    expect(three).toBe(
      "Leave it and your dispatcher bids at Sun 18:00 on 3 other loads, not this one. The best one makes about +14 (Columbus, GA → Edwardsville, IL at 2.21/mi). It'll win one at most, maybe none.",
    );
    expect(lines44(three)).toBeLessThanOrEqual(9);
    // A truck under a notice that runs: nothing about sitting.
    expect(PENDING.insteadAlsoBids("Sat 06:00", 0, 0, null, "runs")).toBe("It's the only load it bids on at Sat 06:00. Another carrier could book it first, or the bid could lose.");
  });
});

describe("1(d): the log says what became of the load the card named", () => {
  const shown = async (how: "booked" | "local" | "gone" | "forgot"): Promise<string> => {
    const { g, c, truck } = await sitting();
    return withGame(g, () => {
      clearBoard(g);
      if (how === "local") awayFromHome(g, c, truck);
      const l = biddable(g, c, truck, 0);
      fresh(g);
      insteadLine(g.w, c, truck, bidCard(g, c, truck, l));
      if (how === "forgot") forgetShown(g.w);
      if (how === "booked" || how === "forgot") {
        l.status = "assigned";
        l.carrierId = otherCarrier(g, c).id;
      } else if (how === "local") l.localUntilRound = g.w.round + 1;
      else g.w.loads.delete(l.id);
      toRound(g);
      return didLines(g.w, c).find((s) => s.includes("no bid.")) ?? "";
    });
  };
  it("booked by another carrier; held for local carriers; off the board; and nothing once the memory is gone", async () => {
    expect(await shown("booked")).toContain("was booked by another carrier before the round.");
    // Page batch P19, item 3: the round's no-bid entry names the held load and when it opens (NamedLoad), so its line says
    // it and the page adds nothing of its own.
    const local = await shown("local");
    expect(local).toMatch(/ → .+ opens to everyone from /);
    expect(local).not.toContain("went back to local carriers first as the round opened.");
    expect(await shown("gone")).toContain("was off the board by the round.");
    expect(await shown("forgot")).not.toContain("The load it was going to bid on");
  });
});

describe("1(e): a load in its locals-first round, for a carrier that is not local", () => {
  it("gets no Next load card; its board row is blocked with the hold's own words", async () => {
    const { g, c, truck } = await sitting();
    await withGame(g, () => {
      clearBoard(g);
      awayFromHome(g, c, truck);
      const l = biddable(g, c, truck, 0);
      l.localUntilRound = g.w.round + 2;
      fresh(g);
      expect(nextThree(g.w, c, truck).some((x) => x.row.l.id === l.id)).toBe(false);
      // Page batch P30, item 9: the hour the hold opens to a visitor, read from the hold; a pickup that closes first says so.
      expect(rowOf(g, c, truck, l).block).toBe(localClosesFirst(g.w, l) ? PENDING.wallLocalCloses(whenAt(g.w, l.latestPickupT!)) : WALL.localFirst(localOpensWords(g.w, l)));
    });
  });
});

describe("2: the not-yet-planned line", () => {
  it("the words, at most six lines with the default rules, and seven at a long region", () => {
    const s = PENDING.insteadNotFree(12, "Tue 12:42", "Tue 06:00", RULES);
    expect(s).toBe("The truck is free about Tue 12:42, often sooner. Leave it and your dispatcher bids from 12 h before that, first at Tue 06:00, give or take a round. It bids on loads that end anywhere, at break-even +5% or better, up to 180 mi empty. It might win none.");
    expect(lines44(s)).toBeLessThanOrEqual(6);
    expect(lines44(PENDING.insteadNotFree(12, "Tue 12:42", "Tue 06:00", LONG_RULES))).toBeLessThanOrEqual(7);
    expect(PENDING.nextCardWhen("Tue 12:42", "Wed 18:00")).toBe("Pick up about Tue 12:42 · Deliver by Wed 18:00");
  });

  it("the free time is the planner's: a receiver dock it counts shut at the planned arrival is open at the real one, and the truck is free hours sooner", async () => {
    const { g, c, truck } = await sitting();
    await withGame(g, () => {
      clearBoard(g);
      c.orders = c.orders.filter((o) => o.kind === "homeTime");
      const l = loadFrom(g, truck, truck.hub, { bookNow: 3, ceiling: 4 }, 2);
      expect(g.act({ type: "book_load", truckId: truck.id, loadId: l.id }).ok).toBe(true);
      for (let i = 0; i < 48 && truck.status !== "loaded"; i++) g.stepHour();
      expect(truck.status).toBe("loaded");
      const r = Run.start(g.w, truck);
      r.legLeft(truck);
      const arr = r.t;
      const D = g.w.cfg.time.gameMinutesPerDay;
      const close = Math.ceil(((arr % D) + 1) / 60);
      const k = g.w.cfg.docks;
      g.w.cfg = { ...g.w.cfg, docks: { ...k, enabled: true, appointmentCommodities: [], byEquipment: { ...k.byEquipment, [truck.trailer]: "daylight" }, hours: { ...k.hours, daylight: { open: 0, close, days: [0, 1, 2, 3, 4, 5, 6] } } } };
      const before = freeOf(g.w, truck).run.t;
      // Counted shut (within the plan's margin of its close), so the figure waits for the next opening, past midnight.
      expect(before).toBeGreaterThanOrEqual((Math.floor(arr / D) + 1) * D);
      let after = before;
      for (let i = 0; i < 72; i++) {
        g.stepHour();
        if (truck.status === "idle") {
          after = g.w.t;
          break;
        }
      }
      expect(after).toBeLessThan(before - 60);
    });
  });
});

describe("3: Julia's step that appears on its own", () => {
  it("a new step on a phone raises the sheet; a pay card waits; a laptop and the same step again do nothing", () => {
    expect(stepArrives(null, "haul", true, false)).toBe("raise");
    expect(stepArrives("book", "haul", true, true)).toBe("wait");
    expect(stepArrives("book", "haul", false, false)).toBe("none");
    expect(stepArrives("haul", "haul", true, false)).toBe("none");
    const ui = src("ui", "Walkthrough.tsx");
    expect(ui).toContain("{only ? null : <StepArrive id={step.id} />}");
    // Never lower: only "full" is ever set here.
    expect(ui.match(/setSheet\("([a-z]+)"\)/g)!.every((x) => x === 'setSheet("full")')).toBe(true);
  });
});

describe("4: the shoulder ticket points to the tick", () => {
  it("with the dispatcher on and off; not before the form shows; not once ticked", async () => {
    const { g, c } = await game();
    const text = "Truck 1 got a 250 FD ticket for stopping on the shoulder. Spend the night at a rest area or a truck stop.";
    const b = g.w.cfg.businesses;
    g.w.cfg = { ...g.w.cfg, businesses: { ...b, enabled: true, parking: { ...b.parking, stopInTown: true } } };
    const pointer = PENDING.shoulderPointer(PENDING.nightStopSwitchName, "Your dispatcher", "More rules");
    // businesses.parking.townByDefault (the live levers since 0.28.0): a new company starts with the tick on; off here.
    expect(c.nightStop).toBe("town");
    c.nightStop = "shoulder" as Company["nightStop"];
    c.firstHandBidDay = 0;
    expect(ticketWithPointer(g.w, c, text)).toBe(`${text} ${pointer}`);
    c.orders = c.orders.filter((o) => o.kind !== "bid");
    expect(ticketWithPointer(g.w, c, text)).toBe(`${text} ${pointer}`);
    c.nightStop = "town";
    expect(ticketWithPointer(g.w, c, text)).toBe(text);
    expect(ticketWithPointer(g.w, c, "Truck 1: weighed.")).toBe("Truck 1: weighed.");
    expect(src("main.tsx")).toContain("truckWords(ticketWithPointer(w, other ? null : s.player, e.text))");
  });
});

describe("5: days off ordered stays on the truck card", () => {
  it("each order while it stands, and none once the driver is home", async () => {
    const { g, c, truck } = await sitting();
    await withGame(g, () => {
      const d = g.w.staff[truck.driverId - 1]!;
      d.wantsHome = true;
      const home = placeWithState(g.w, placeOfHub(c.homeHub));
      const s = orderedLine(g.w, c, truck)!;
      expect(s).toMatch(new RegExp(`^Days off ordered: it heads home to ${home} on a load going that way, or empty once it's within [\\d,]+ mi or has waited \\d+ days?\\. Then it takes \\d+ days? off\\.$`));
      expect(lines44(s)).toBeLessThanOrEqual(4);
      d.wantsHome = false;
      const l = loadFrom(g, truck, truck.hub, {}, 0);
      truck.loadId = l.id;
      truck.homeAfter = "work";
      expect(orderedLine(g.w, c, truck)).toBe(`Run home ordered: it runs empty to ${home} after this load, then goes back to work with no days off.`);
      truck.loadId = null;
      truck.homeAfter = undefined;
      d.wantsHome = true;
      d.homeUntilDay = dayOf(g.w.t, g.w.cfg) + 3;
      expect(orderedLine(g.w, c, truck)).toBeNull();
    });
  });
});

describe("6: one line for what sitting costs, against the engine's charge at the day's end", () => {
  const charged = async (where: "home" | "away" | "daysOff"): Promise<{ said: number; paid: number }> => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    c.orders = [];
    clearBoard(g);
    const D = g.w.cfg.time.gameMinutesPerDay;
    if (where === "away") {
      const h = g.w.net.hubs.map((_, i) => i).find((x) => hubMiles(g.w, c.homeHub, x) > 600)!;
      truck.hub = h;
      truck.place = placeOfHub(h);
    }
    if (where === "daysOff") g.w.staff[truck.driverId - 1]!.homeUntilDay = dayOf(g.w.t, g.w.cfg) + 3;
    // Idle for under a day now, a full day by the day's end: the case the two lines told apart.
    const end = (Math.floor(g.w.t / D) + 1) * D;
    truck.idleSinceT = end - D - 30;
    const said = sitCostOf(g.w, truck)?.perDiemFd ?? 0;
    let paid = 0;
    const post = g.w.ledger.post.bind(g.w.ledger);
    g.w.ledger.post = ((t: number, from: string, to: string, fd: number, ref: string, mode?: never) => {
      if (to === "sink:per_diem" && from === companyAccount(c.id)) paid += fd;
      return post(t, from, to, fd, ref, mode);
    }) as typeof g.w.ledger.post;
    while (g.w.t < end) g.stepHour();
    return { said, paid };
  };
  it("away: named, the engine's figure; at home and on days off at home: not named, none charged", async () => {
    const away = await charged("away");
    expect(away.said).toBeGreaterThan(0);
    expect(away.said).toBe(Math.round(away.paid));
    for (const w of ["home", "daysOff"] as const) {
      const x = await charged(w);
      expect(x.said).toBe(0);
      expect(x.paid).toBe(0);
    }
  });
});

describe("7: the month's lessor row ties to the pay cards' rows", () => {
  const month = (cards: number | undefined, loads = 8) =>
    ({
      fromDay: 0, closedDay: 30, drawFd: 0, keptFd: 1_000, idleFuelFd: 0, loads: 8,
      spent: [{ line: "lessor", fd: 7_581 }], earned: [],
      delivered: { dispatcher: { loads, profitFd: 1_000 }, owner: { loads: 0, profitFd: 0 } },
      offCard: { costs: { minimum: 1_272 }, income: {}, cardDrawFd: 0, idleFuelFd: 0, cardRows: { fuel: 0, upkeep: 0, tolls: 0, driver: 0, ...(cards === undefined ? {} : { lessor: cards }) } },
    }) as unknown as Parameters<typeof monthBridge>[0];
  it("every card counted: the note with both figures; a card missing, or the figures apart: none", () => {
    expect(monthBridge(month(6_309)).lessorNote).toBe("The lessor rows on your pay cards add up to 6,309. The other 1,272 is the weekly lease minimum, paid out of the same 25%.");
    expect(monthBridge(month(6_309, 7)).lessorNote ?? null).toBeNull();
    expect(monthBridge(month(5_900)).lessorNote).toBeNull();
    expect(monthBridge(month(undefined)).lessorNote).toBeNull();
    expect(PENDING.monthLessorNote("6,309", "1,272", "25%", { share: "1,000", cash: "272" })).toBe(
      "The lessor rows on your pay cards add up to 6,309. The other 1,272 is the weekly lease minimum: 1,000 of it came out of the same 25%, and 272 came from cash at a week's close.",
    );
    expect(src("hear.ts")).toContain("rows: { fuel: card.fuel, upkeep: card.upkeep, tolls: card.tolls, driver: card.driver, lessor } });");
  });
});

describe("8: the round with no line, rebuilt; 8(b): a logged line reads the same", () => {
  it("the engine keeps every round's no-bid entry, and the log folds the run into one line; with the record off, the newest only", async () => {
    const { g, c, truck } = await sitting();
    await withGame(g, () => {
      c.orders = c.orders.filter((o) => o.kind !== "reposition");
      clearBoard(g);
      fresh(g);
      const r1 = toRound(g);
      clearBoard(g);
      const first = dispatchLogWithNoBids(g.w, c.id).find((e) => e.kind === "noBid" && e.round === r1 && e.truckId === truck.id)!;
      expect(first).toBeDefined();
      for (let i = 0; i < 6; i++) g.stepHour();
      clearBoard(g);
      const r2 = toRound(g);
      const log = dispatchLogWithNoBids(g.w, c.id).filter((e): e is NoBidEntry => e.kind === "noBid" && e.truckId === truck.id);
      // Page batch P19, item 3: with dispatcher.limits.record (the live levers) logNoBid keeps each round's entry, and the
      // log folds the run into one line in the director's form, from the first round's time to the last's.
      expect(log.map((e) => e.round)).toEqual([r1, r2]);
      const line = didLines(g.w, c).find((s) => s.includes(`Truck ${truckNumber(g.w, truck)}: no bid`))!;
      expect(line.startsWith(`${whenAt(g.w, first.t)} to ${whenAt(g.w, log[1]!.t)} · Truck ${truckNumber(g.w, truck)}: no bid, 2 rounds. `)).toBe(true);
      expect(line).not.toContain("either");
    });
  });

  it("with the record off, the engine keeps only the newest no-bid of a run, and its line is that round's alone", async () => {
    const { g, c, truck } = await sitting();
    g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, record: { enabled: false } } as Limits } };
    await withGame(g, () => {
      c.orders = c.orders.filter((o) => o.kind !== "reposition");
      clearBoard(g);
      fresh(g);
      toRound(g);
      clearBoard(g);
      for (let i = 0; i < 6; i++) g.stepHour();
      clearBoard(g);
      const r2 = toRound(g);
      const log = dispatchLogWithNoBids(g.w, c.id).filter((e): e is NoBidEntry => e.kind === "noBid" && e.truckId === truck.id);
      expect(log.map((e) => e.round)).toEqual([r2]);
      const line = didLines(g.w, c).find((s) => s.includes(`Truck ${truckNumber(g.w, truck)}: no bid`))!;
      expect(line.startsWith(`${whenAt(g.w, log[0]!.t)} · Truck ${truckNumber(g.w, truck)}: no bid. `)).toBe(true);
    });
  });

  it("the same entry with the truck idle, moving and loaded, and with the orders changed after, gives the same words", async () => {
    const { g, c, truck } = await sitting();
    await withGame(g, () => {
      const e = { kind: "noBid", t: g.w.t, round: g.w.round, truckId: truck.id, cause: "nothing", loads: 0 } as NoBidEntry;
      const idle = noBidLine(g.w, c, e);
      expect(idle).toContain("No load it can haul in reach.");
      truck.status = "repositioning";
      expect(noBidLine(g.w, c, e)).toBe(idle);
      truck.status = "loaded";
      expect(noBidLine(g.w, c, e)).toBe(idle);
      truck.status = "idle";
      c.orders = c.orders.map((o) => (o.kind === "bid" ? { ...o, maxDeadheadMi: 0 } : o));
      expect(noBidLine(g.w, c, e)).toBe(idle);
      const local = { ...e, cause: "notDispatchers", n: 1, which: [{ why: "local", n: 1 }] } as NoBidEntry;
      expect(noBidLine(g.w, c, local)).toMatch(/held for local carriers\.$/);
    });
  });
});

describe("9: a load named on the truck card carries its states", () => {
  it("Next, Now, booked by your dispatcher, and the run home's job", async () => {
    const { g, c, truck } = await sitting();
    await withGame(g, () => {
      const l = loadFrom(g, truck, truck.hub, { status: "assigned", carrierId: c.id, latestPickupT: g.w.t + 600 } as Partial<Load>, 0);
      truck.nextLoadId = l.id;
      const lane = `${placeWithState(g.w, l.originPlace)} → ${placeWithState(g.w, l.destPlace)}`;
      if (g.w.cfg.windows) expect(nowNext(g.w, c, truck).next).toContain(`Next: ${lane} · pick up by`);
      if (g.w.cfg.windows) expect(slotTakenLine(g.w, c, truck)).toContain(`Next load, booked by your dispatcher: ${lane}.`);
      expect(queuedJob(g.w, c, truck).lane).toBe(lane);
      expect(lane).toMatch(/, [A-Z]{2} → .*, [A-Z]{2}$/);
    });
  });
});

describe("10: shorter paragraphs", () => {
  it("the days-off row at six lines or fewer, each case true", () => {
    const run = PENDING.afterDaysRun("Henderson", "278", "247", true);
    const all = PENDING.afterDaysConfirm("400", 2, 5, PENDING.homeMinimumDue("Mon 00:00", "318", "all"), run, true);
    expect(all).toBe("Head home after this load for 5 days off? On a load toward home, or empty once it's within 400 mi or waits 2 days: from Henderson 278 mi, about 247 FD from cash. This load pays the 318 still owed on the lease minimum. You can't call it off later.");
    expect(lines44(all)).toBeLessThanOrEqual(6);
    const none = PENDING.afterDaysConfirm("400", 2, 5, PENDING.homeMinimumDue("Mon 00:00", "318"), run, true);
    expect(none).toContain("The 318 still owed on the lease minimum is due Mon 00:00.");
    expect(lines44(none)).toBeLessThanOrEqual(6);
    const met = PENDING.afterDaysConfirm("400", 2, 5, null, run, true);
    expect(lines44(met)).toBeLessThanOrEqual(6);
    // A load that pays part of the minimum: seven lines, the one case left over.
    expect(PENDING.homeMinimumDue("Mon 00:00", "318", "120", "198")).toBe("This load pays 120 of your unpaid 318 lease minimum, leaving 198 due Mon 00:00.");
    const work = PENDING.afterHomeConfirm("Henderson", "278", "247", true, true);
    expect(work).toBe("Run it home after this load, then keep working? It runs home empty once a job ends with no load booked ahead: from Henderson about 278 mi, about 247 FD from cash. You can't call it off later.");
    expect(lines44(work)).toBeLessThanOrEqual(5);
  });

  it("Julia's The truck rolls at eleven lines or fewer, her own line last (round 2)", async () => {
    const { g, c } = await game();
    const step = walkSteps(g.w.cfg).find((x) => x.id === "haul")!;
    const say = stepText(step, g.w, c).say;
    expect(say.reduce((n: number, p: string) => n + lines44(p), 0)).toBeLessThanOrEqual(11);
    expect(say[say.length - 1]!.endsWith("The ETA on its card counts the wait. I know a long haul when I see one, and I still like watching them go.")).toBe(true);
    expect(say.join(" ")).toContain("parking on the shoulder gets you a ticket");
    expect(say.join(" ")).toContain("The ETA on its card counts the wait.");
  });
});

describe("12: Stop empty runs asks first", () => {
  it("its row's words, and both buttons go through it", async () => {
    const { g, c } = await sitting();
    await withGame(g, () => {
      const x = stopRunsTap(g.w, c);
      expect(x.go).toBe("Stop empty runs");
      expect(x.ask).toBe("Stop empty runs? This turns the order off for every truck and drops any planned run. If you turn it back on under More rules on Your dispatcher's card, it makes a new plan at a later round.");
      expect(PENDING.stopRunsConfirm(1, "Fri 18:00")).toBe("Stop empty runs? This turns the order off for every truck and drops the run planned for Fri 18:00. If you turn it back on under More rules on Your dispatcher's card, it makes a new plan at a later round.");
      expect(lines44(PENDING.stopRunsConfirm(1, "Fri 18:00"))).toBeLessThanOrEqual(5);
      // Page batch P18, item 11: the row keyed by the card it stands in (NoticeLine's place).
      expect(src("ui", "LimitsUI.tsx")).toContain("<TwoTap t={t} x={stopRunsTap(w, c, place)} go={() => stopEmptyRuns(c)}>");
      expect(src("logic.tsx")).toContain("run: () => askStopRuns(t, ask.key, ask.sig)");
    });
  });
});

describe("13: the floor's bound and the day's hours", () => {
  it("the floor keeps to the engine's 0 to 5, and the toast says when a figure is cut", async () => {
    const { g, c } = await sitting();
    expect(FLOOR_MAX_PCT).toBe(500);
    const f = formOf(c.orders);
    const floorOf = (pct: number) => (ordersFrom({ ...f, floor: pct }, true, c.orders, true).find((o) => o.kind === "floor") as Extract<StandingOrder, { kind: "floor" }>).breakEvenPlusPct;
    expect(floorOf(60)).toBeCloseTo(0.6);
    expect(floorOf(900)).toBe(5);
    expect(g.act({ type: "set_standing_orders", orders: ordersFrom({ ...f, floor: 900 }, true, c.orders, true) }).ok).toBe(true);
    expect(g.act({ type: "set_standing_orders", orders: [{ kind: "floor", breakEvenPlusPct: 5.01 }] }).ok).toBe(false);
    expect(savedToast(Number.NaN, [], 800, 900)).toContain("Floor saved as +500%, the most allowed.");
    expect(savedToast(Number.NaN, [], 800, 60)).not.toContain("Floor saved");
    expect(src("ui", "panels", "Dispatcher.tsx")).toContain('id="o-floor" min="0" max={FLOOR_MAX_PCT}');
  });

  it("the day's hours read a fresh day once the duty day's reset has passed, as the planner does", async () => {
    const { g, truck } = await game();
    truck.shiftDrivenMin = 306;
    truck.shiftStartT = g.w.t - 60;
    truck.offDutySinceT = g.w.t - 60;
    expect(dayDrivenMin(g.w, truck)).toBe(306);
    truck.shiftStartT = g.w.t - 30 * 60;
    truck.offDutySinceT = g.w.t - 20 * 60;
    expect(dayDrivenMin(g.w, truck)).toBe(0);
  });
});

describe("R1 (round 2), since page batch P19: the log's clauses from the engine's own entry", () => {
  /** The truck's no-bid entry written at this minute, from the engine's log. */
  const noBidNow = (g: TestGame, c: Company, truck: Truck): NoBidEntry =>
    dispatchLogWithNoBids(g.w, c.id).filter((e): e is NoBidEntry => e.kind === "noBid" && e.truckId === truck.id && e.t === g.w.t).pop()!;
  /** The same words with the truck idle, moving and loaded, and with the bid order's figures and price mode changed after. */
  const sameEverywhere = (g: TestGame, c: Company, truck: Truck, read: () => string): void => {
    const was = read();
    const keep = { status: truck.status, idleSinceT: truck.idleSinceT, sitSinceT: truck.sitSinceT, orders: c.orders };
    for (const st of ["repositioning", "loaded", "toPickup", "idle"] as const) {
      truck.status = st;
      expect(read()).toBe(was);
    }
    truck.idleSinceT = g.w.t + 60;
    truck.sitSinceT = g.w.t + 60;
    c.orders = c.orders.map((o) => (o.kind === "bid" ? { ...o, maxDeadheadMi: 30, price: { ...o.price, mode: o.price.mode === "clearsNear" ? "breakEvenPlus" : "clearsNear" } } as StandingOrder : o));
    expect(read()).toBe(was);
    g.stepHour();
    expect(read()).toBe(was);
    Object.assign(truck, { status: keep.status, idleSinceT: keep.idleSinceT, sitSinceT: keep.sitSinceT });
    c.orders = keep.orders;
  };

  it("a no-bid round's reach: the entry's own (Judged.reachMi), the same whatever the truck and orders do after; plain without it", async () => {
    const { g, c, truck } = await sitting();
    await withGame(g, () => {
      clearBoard(g);
      logNoBid(g.w, c, truck, { cause: "nothing", loads: 0 });
      const plain = noBidNow(g, c, truck);
      expect(noBidLine(g.w, c, plain)).toContain("No load it can haul in reach.");
      logNoBid(g.w, c, truck, { cause: "nothing", loads: 0 }, { reachMi: 236.4, ownerMi: 180, noLoadHours: 30 });
      const e = noBidNow(g, c, truck);
      expect(noBidLine(g.w, c, e)).toContain("No load it can haul within 236 mi empty.");
      sameEverywhere(g, c, truck, () => noBidLine(g.w, c, e));
      expect(noBidLine(g.w, c, plain)).toContain("No load it can haul in reach.");
    });
  });

  it("a held load names its lane and opens at its own round, from the entry (NamedLoad.opensT)", async () => {
    const { g, c, truck } = await sitting();
    await withGame(g, () => {
      clearBoard(g);
      awayFromHome(g, c, truck);
      const l = biddable(g, c, truck, 0);
      l.localUntilRound = g.w.round + 2;
      fresh(g);
      logNoBid(g.w, c, truck, { cause: "notDispatchers", loads: 1, n: 1, which: [{ why: "local", n: 1 }] });
      expect(noBidLine(g.w, c, noBidNow(g, c, truck))).toMatch(/held for local carriers\.$/);
      const opens = roundT(g.w, l.localUntilRound + 1);
      logNoBid(g.w, c, truck, { cause: "notDispatchers", loads: 1, n: 1, which: [{ why: "local", n: 1 }] }, { reachMi: 180, named: { loadId: l.id, fromPlace: l.originPlace, toPlace: l.destPlace, opensT: opens } });
      const e = noBidNow(g, c, truck);
      const line = noBidLine(g.w, c, e);
      const lane = `${placeWithState(g.w, l.originPlace)} → ${placeWithState(g.w, l.destPlace)}`;
      expect(line.endsWith(`${PENDING.didNoBidNotYours([PENDING.didNoBidWhich("local", 1)], null)}${PENDING.didNoBidOpens(lane, whenAt(g.w, opens))}.`)).toBe(true);
      sameEverywhere(g, c, truck, () => noBidLine(g.w, c, e));
      // The load gone after: the entry stands.
      g.w.loads.delete(l.id);
      expect(noBidLine(g.w, c, e)).toBe(line);
    });
  });

  it("a lost bid over the floor says how its order priced; a won bid past the owner's figure says so, with the hours with no load", async () => {
    const { g, c, truck } = await sitting();
    await withGame(g, () => {
      const [a, b] = [placeOfHub(1), placeOfHub(2)];
      const order = c.orders.findIndex((o) => o.kind === "bid");
      const own = 180;
      const base = { kind: "bid", t: g.w.t, round: g.w.round, truckId: truck.id, order, rate: 3.1, breakEven: 3, netFd: 50, profitFd: 50, fromPlace: a, toPlace: b } as const;
      const lost = { ...base, loadId: 9_100_001, dhMi: 20, atFloor: false, result: "lost", lostTo: { companyId: 1, rate: 2.9, name: "Rival Lines" } } as unknown as DispatchLogEntry;
      const won = { ...base, loadId: 9_100_002, dhMi: own + 100, atFloor: false, result: "won" } as unknown as DispatchLogEntry;
      // Written without what they were judged against (the record off, or before it was kept): the plain words.
      expect(didLine(g.w, c, lost)!.endsWith("Your bid was over your floor. This one cleared lower.")).toBe(true);
      expect(didLine(g.w, c, won)).not.toContain("past your");
      const lostJ = { ...lost, price: { mode: "clearsNear", pct: 0.1 }, ownerMi: own, noLoadHours: 63, reachMi: 300 } as unknown as DispatchLogEntry;
      const wonJ = { ...won, price: { mode: "breakEvenPlus", pct: 0.1 }, ownerMi: own, noLoadHours: 63, reachMi: 300 } as unknown as DispatchLogEntry;
      logDispatch(g.w, c, lostJ);
      logDispatch(g.w, c, wonJ);
      expect(didLine(g.w, c, lostJ)!.endsWith(PENDING.didOverFloor(true))).toBe(true);
      expect(didLine(g.w, c, wonJ)).toContain(`, ${fdFull(own + 100)} mi empty (past your ${fdFull(own)} mi, after ${hoursLabel(63)} with no load): won`);
      sameEverywhere(g, c, truck, () => `${didLine(g.w, c, lostJ)} | ${didLine(g.w, c, wonJ)}`);
    });
  });
});

describe("the producer's amendments", () => {
  it("days off ordered and the load in hand ends at home: the line says they start at the delivery, and the round is no promise", async () => {
    const { g, c, truck } = await sitting();
    await withGame(g, () => {
      clearBoard(g);
      const lanes = g.w.net.lanes.filter((y) => y.origin === truck.hub && y.dest !== truck.hub);
      const far = lanes.reduce((a, b) => (hubMiles(g.w, truck.hub, b.dest) > hubMiles(g.w, truck.hub, a.dest) ? b : a));
      const l = loadFrom(g, truck, truck.hub, { bookNow: 3, ceiling: 4 }, lanes.indexOf(far));
      expect(g.act({ type: "book_load", truckId: truck.id, loadId: l.id }).ok).toBe(true);
      expect(dispatcherWouldBid(g.w, c, truck)?.skip).toBe("notFree");
      // Page batch P20, item 5: with windows.planFromUsual, the usual free time in place of "often sooner".
      expect(insteadLine(g.w, c, truck)).toContain(usualShown(g.w, c) ? "usually free about" : "often sooner");
      const d = g.w.staff[truck.driverId - 1]!;
      const home = c.homeHub;
      // Ordered, and the load ends away from home: page batch P18, item 3, what the home rule does for the truck after it.
      d.wantsHome = true;
      expect(hubMiles(g.w, home, l.dest)).toBeGreaterThan(g.w.cfg.map.nearbyRadiusMi);
      expect(insteadLine(g.w, c, truck)).toContain("The driver is due home. Leave it and your dispatcher bids only on loads toward home.");
      // The load ends at home: the days off start at the delivery.
      c.homeHub = l.dest;
      const line = insteadLine(g.w, c, truck);
      // Page batch P28, item 4: with labor.dueHomePlan the round reads the truck at home once it is planned and places no bid
      // (BidSkip homeNone), so no round is named: no bid until the days off end.
      expect(line).toMatch(/^If you leave it, the \d+ days off already ordered start when this load delivers at home, unless a load is booked ahead first\. Your dispatcher won't bid for this truck until the days off end\.$/);
      expect(lines44(line)).toBeLessThanOrEqual(6);
      // Not ordered: the usual line again.
      d.wantsHome = false;
      expect(insteadLine(g.w, c, truck)).toContain(usualShown(g.w, c) ? "usually free about" : "often sooner");
      c.homeHub = home;
    });
  });

  it("a lost bid's line says whose bid it was", () => {
    expect(PENDING.didAtFloor).toBe(". Your bid was your floor for that load.");
    expect(PENDING.didOverFloorPlain).toBe(". Your bid was over your floor. This one cleared lower.");
  });
});

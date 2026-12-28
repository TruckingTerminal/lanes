import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  breakEvenPerMile,
  canMake,
  freeOf,
  fuelPrice,
  logDispatch,
  lookaheadValue,
  MANUAL_BID_MAX_DEADHEAD_MI,
  settlementShare,
  teamOf,
  type Company,
  type StandingOrder,
  type Truck,
} from "@lanes/engine";
import type { EconomyConfig } from "@lanes/config";
import { boardRows, rateShown } from "../src/board.js";
import { booksAfterHour, monthReport, noteDelivered, openMonth } from "../src/books.js";
import { PENDING } from "../src/copy-pending.js";
import { formOf, ordersFrom } from "../src/dispatcherform.js";
import { fdFull, profitSigned } from "../src/format.js";
import { CHIP } from "../src/copy.js";
import { emptyRun } from "../src/rolling.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { cheapOutLossFd, didLines, floorAtRound, DID_LINES, insteadLine, limitsShown, nextMarkLine, nextThree, noticeLine, sheetChoice, switchOnOrders, TOWARD_HOME_MI, type NextCard } from "../src/limitsui.js";
import { letDispatcherBid } from "../src/logic.js";
import { S } from "../src/state.js";
import { DispatcherDid, NextLoadCard, NoticeLine } from "../src/ui/LimitsUI.js";
import { whenAt } from "../src/windowsui.js";
import { placeMiles, placeOfHub, placeToll, roundT } from "@lanes/engine";
import { PLACE_OF_HUB } from "@lanes/data";
import { newOwnerDispatch, STARTER_TRUCK, starterBreakEven, trueBreakEven } from "../src/breakeven.js";
import { off027 } from "./off027.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * The dispatcher inside the owner's limits on the page (dispatcher.limits.enabled; the page batch C1): the switch-on
 * sheet's orders, the truck card's three next loads, what the dispatcher did, the notice before an empty move and the
 * month report's split. Everything new shows only with the switch on for the world; with it off the page is as before.
 */
const ON: EconomyConfig = { ...GAME_RUN, dispatcher: { ...GAME_RUN.dispatcher, limits: { ...GAME_RUN.dispatcher.limits, enabled: true } } };

/** Off: the page as it was before ruleset 0.27.0 turned the dispatcher's switches on live (off027). */
async function game(on: boolean, seed = 4_242): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, on ? ON : off027(GAME_RUN));
  const c = g.join("Limits Freight", "oo", "LAX")!;
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  return { g, c, truck };
}
const withGame = async <T,>(g: TestGame, run: () => T | Promise<T>): Promise<T> => {
  S.game = g as never;
  try {
    return await run();
  } finally {
    S.game = null;
    S.limitsSheet = null;
  }
};

describe("with the switch off the page is as before", () => {
  it("nothing new draws, and the form writes the orders it wrote before", async () => {
    const { g, c, truck } = await game(false);
    expect(g.w.cfg.dispatcher.limits.enabled).toBe(false);
    await withGame(g, () => {
      expect(limitsShown(g.w)).toBe(false);
      expect(NoticeLine({ t: truck })).toBeNull();
      expect(DispatcherDid({ c })).toBeNull();
      expect(noticeLine(g.w, c, truck)).toBeNull();
      // The form: no region order, and the floor as it was (no cheapOut key).
      const f = formOf(PLAYER_DISPATCHER_ORDERS);
      expect(f.region).toBeUndefined();
      expect(f.cheapOut).toBe(false);
      const out = ordersFrom(f, true, PLAYER_DISPATCHER_ORDERS);
      expect(out.some((o) => o.kind === "region")).toBe(false);
      expect(out.find((o) => o.kind === "floor")).toEqual({ kind: "floor", breakEvenPlusPct: 0 });
      // A region in the form is never written with the switch off (the engine refuses the order then).
      expect(ordersFrom({ ...f, region: 300, cheapOut: true }, true, PLAYER_DISPATCHER_ORDERS).some((o) => o.kind === "region" || (o.kind === "floor" && "cheapOut" in o))).toBe(false);
    });
  });
});

describe("the switch-on sheet (Q1: how far from home, the least a load must leave you, the cheap way out)", () => {
  it("Let the dispatcher bid opens the sheet with the switch on, and changes no order by itself", async () => {
    const { g, c } = await game(true);
    await withGame(g, () => {
      const before = JSON.stringify(c.orders);
      letDispatcherBid();
      expect(S.limitsSheet).not.toBeNull();
      expect(JSON.stringify(c.orders)).toBe(before);
    });
  });

  it("opens on the default region and +5%, unticked; the orders it saves are taken and read back by the form", async () => {
    const { g, c } = await game(true);
    const x = sheetChoice(g.w, c);
    // With the live empty-run rule (0.27.0, dispatcher.limits.repositionPays) the sheet carries its tick, unticked.
    expect(x).toEqual({ regionMi: g.w.cfg.dispatcher.limits.defaultRegionMi, margin: 0.05, cheapOut: false, emptyRun: false });
    const orders = switchOnOrders(c.orders, { regionMi: 300, margin: 0.1, cheapOut: true });
    expect(orders.filter((o) => o.kind === "region")).toEqual([{ kind: "region", radiusMi: 300 }]);
    expect(orders.find((o) => o.kind === "floor")).toEqual({ kind: "floor", breakEvenPlusPct: 0.1, cheapOut: true });
    expect(orders.find((o) => o.kind === "bid")).toEqual(PLAYER_DISPATCHER_ORDERS.find((o) => o.kind === "bid"));
    expect(g.act({ type: "set_standing_orders", orders }).ok).toBe(true);
    expect(sheetChoice(g.w, c)).toEqual({ regionMi: 300, margin: 0.1, cheapOut: true, emptyRun: false });
    // The full form under More rules reads the same three and writes them back.
    const f = formOf(c.orders);
    expect(f.region).toBe(300);
    expect(f.cheapOut).toBe(true);
    expect(f.floor).toBe(10);
    const back = ordersFrom(f, true, c.orders, true);
    expect(back.find((o) => o.kind === "region")).toEqual({ kind: "region", radiusMi: 300 });
    expect(back.find((o) => o.kind === "floor")).toEqual({ kind: "floor", breakEvenPlusPct: 0.1, cheapOut: true });
    expect(g.act({ type: "set_standing_orders", orders: back }).ok).toBe(true);
    // Anywhere is a region order of null; switching on again keeps one region order.
    const again = switchOnOrders(c.orders, { regionMi: null, margin: 0, cheapOut: false });
    expect(again.filter((o) => o.kind === "region")).toEqual([{ kind: "region", radiusMi: null }]);
  });

  it("the most one load can lose with the tick: cheapOutShare under the truck's own break-even on 800 miles, after the lessor and the fee", async () => {
    const { g, truck } = await game(true);
    const be = breakEvenPerMile(g.w.cfg, truck, fuelPrice(g.w), 800, 0);
    const keep = 1 - g.w.cfg.costs.npcLeaseShareOfGross - settlementShare(g.w.cfg);
    expect(cheapOutLossFd(g.w, truck)).toBe(Math.round(g.w.cfg.dispatcher.limits.cheapOutShare * be * 800 * keep));
    expect(cheapOutLossFd(g.w, truck)).toBeGreaterThan(0);
  });
});

describe("the truck card's next load: one card and a fold (ruling 4 of 2026-12-08)", () => {
  it("none under break-even, no repeats, each one the truck can make; the best a day the dispatcher would bid on first, then the best with the reload", async () => {
    const { g, c, truck } = await game(true);
    const w = g.w;
    const cards = nextThree(w, c, truck);
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.length).toBeLessThanOrEqual(3);
    expect(new Set(cards.map((x) => x.row.l.id)).size).toBe(cards.length);
    const free = freeOf(w, truck);
    const all = boardRows(w, c, truck, { dest: "any", maxDh: MANUAL_BID_MAX_DEADHEAD_MI, query: "" }).filter((r) => !r.block && r.profitBook >= 0 && canMake(w, truck, r.l, free).ok);
    for (const x of cards) {
      expect(x.row.profitBook).toBeGreaterThanOrEqual(0);
      expect(x.row.be).toBeLessThanOrEqual(x.row.l.bookNow);
      expect(canMake(w, truck, x.row.l, free).ok).toBe(true);
      // Your pay beside the profit, never added to it.
      expect(x.payFd).toBe(x.row.draw >= 0.5 ? x.row.draw : null);
      expect(x.perDayFd).toBeCloseTo(x.netFd / x.days, 9);
      // A mark names the first limit that stops the dispatcher; its line is one of the three.
      if (x.mark) expect(nextMarkLine(w, c, x.mark).length).toBeGreaterThan(0);
    }
    expect(cards[0]!.pick).toBe("best");
    // First: the best a day among loads the dispatcher would also bid on, else the best a day of all.
    const clean = cards.filter((x) => x.mark === null);
    if (cards[0]!.mark === null) for (const x of clean) expect(cards[0]!.perDayFd).toBeGreaterThanOrEqual(x.perDayFd);
    else expect(clean).toEqual([]);
    expect(all.length).toBeGreaterThanOrEqual(cards.length);
    if (cards.length >= 2) {
      const team = teamOf(w, c);
      const val = (r: (typeof all)[number]) => r.profitBook + lookaheadValue(w, team, r.l.dest, r.l.equipment);
      const best = Math.max(...all.filter((r) => r.l.id !== cards[0]!.row.l.id).map(val));
      expect(cards[1]!.pick).toBe("reload");
      expect(val(cards[1]!.row)).toBeCloseTo(best, 9);
    }
  });

  it("a truck outside its home region gets, third, the best that ends nearer home", async () => {
    const { g, c, truck } = await game(true);
    const w = g.w;
    // Home moved far away, with a small region: the truck now stands outside it.
    const far = w.net.hubs.map((_, i) => i).sort((a, b) => w.net.miles[b * w.net.hubs.length + truck.hub]! - w.net.miles[a * w.net.hubs.length + truck.hub]!)[0]!;
    c.homeHub = far;
    c.orders = [...c.orders.filter((o) => o.kind !== "region"), { kind: "region", radiusMi: 300 } as StandingOrder];
    const cards = nextThree(w, c, truck);
    const third = cards[2];
    if (third) {
      // "Toward home" only for a load ending at least TOWARD_HOME_MI road miles nearer home; else the next best a day.
      const home = placeOfHub(far);
      if (third.pick === "home") expect(placeMiles(w, third.row.l.destPlace, home)).toBeLessThanOrEqual(placeMiles(w, freeOf(w, truck).place, home) - TOWARD_HOME_MI);
      else expect(third.pick).toBe("next");
    }
    // No label twice.
    expect(new Set(cards.map((x) => x.pick)).size).toBe(cards.length);
  });

  it("a card carries Bid only with a suggested bid; without one it shows Book now alone", async () => {
    const { g, c, truck } = await game(true);
    const cards = nextThree(g.w, c, truck);
    expect(cards.length).toBeGreaterThan(0);
    const g0 = globalThis as { window?: unknown };
    const hadWindow = "window" in g0;
    if (!hadWindow) g0.window = { matchMedia: () => ({ matches: false }) };
    type V = { type?: unknown; props?: { class?: string; children?: unknown } };
    const find = (v: unknown, cls: string, out: V[] = []): V[] => {
      if (Array.isArray(v)) v.forEach((x) => find(x, cls, out));
      else if (v && typeof v === "object" && "props" in v) {
        const n = v as V;
        if (n.props?.class === cls) out.push(n);
        find(n.props?.children, cls, out);
      }
      return out;
    };
    const buttons = (x: NextCard) => {
      const v = NextLoadCard({ t: truck, x });
      // Page batch P11, item 1: Book now sits in a TwoTap, whose children are the button given its first tap: read as drawn.
      // Page batch P20, item 10: Bid sits in a TwoTap too, so it is counted as drawn.
      const all = JSON.stringify(v, (k, val) => (k === "__o" || k === "_owner" || k === "__" || k === "_parent" ? undefined : k === "children" && typeof val === "function" ? val(() => undefined) : val));
      return { bid: (all.match(/"class":"nextbid"/g) ?? []).length, all };
    };
    try {
      await withGame(g, () => {
        const x = cards[0]!;
        const rate = Math.round((x.row.l.bookNow + 0.25) * 100) / 100;
        const withBid = buttons({ ...x, row: { ...x.row, suggest: rate } });
        expect(withBid.bid).toBe(1);
        expect(withBid.all).toContain(PENDING.nextCardBid(rate.toFixed(2)));
        const without = buttons({ ...x, row: { ...x.row, suggest: null } });
        expect(without.bid).toBe(0);
        // Page batch P13, item 5: the sheet's words, rate then the card's profit (CHIP.book).
        expect(without.all).toContain(CHIP.book(rateShown(x.row.l, x.row.l.bookNow), profitSigned(x.netFd)));
        // No "take home", no "going rate out" on a card.
        expect(without.all).not.toMatch(/[Tt]ake home|going rate out/);
      });
    } finally {
      if (!hadWindow) delete g0.window;
    }
  });

  it("under the three: the dispatcher's next round and limits, or that it is off and the truck waits", async () => {
    const { g, c } = await game(true);
    const w = g.w;
    c.orders = c.orders.filter((o) => o.kind !== "bid");
    const truck = w.trucksByCompany.get(c.id)![0]!;
    expect(insteadLine(w, c, truck)).toBe(PENDING.nextLoadsOff);
    c.orders = switchOnOrders(c.orders, { regionMi: 600, margin: 0.05, cheapOut: false });
    c.firstHandBidDay = 0;
    const line = insteadLine(w, c, truck);
    // Page batch P18, item 1: the floor the next round reads.
    expect(line).toContain(PENDING.limitsFloorWords(Math.round(floorAtRound(w, c, truck) * 100)));
    expect(line).toContain(`600 mi of ${w.net.hubs[c.homeHub]!.name}`);
  });
});

describe("what the dispatcher did, and the notice before an empty move", () => {
  it("the last five lines of the log, newest first; the owner's own bookings left out; a bid past the owner's figure says so", async () => {
    const { g, c, truck } = await game(true);
    const w = g.w;
    c.orders = switchOnOrders(c.orders, { regionMi: 600, margin: 0.05, cheapOut: false });
    const own = c.orders.find((o): o is Extract<StandingOrder, { kind: "bid" }> => o.kind === "bid")!.maxDeadheadMi;
    const l = [...w.loads.values()].find((x) => x.status === "open")!;
    const p = { rate: 2.5, breakEven: 2, netFd: 200 };
    logDispatch(w, c, { kind: "bid", t: w.t, round: w.round, truckId: truck.id, loadId: l.id, order: 0, atFloor: false, result: "won", dhMi: own + 110, ownerMi: own, noLoadHours: 0, ...p });
    logDispatch(w, c, { kind: "book", t: w.t, truckId: truck.id, loadId: l.id, via: "bookNow", ...p });
    logDispatch(w, c, { kind: "notice", t: w.t, truckId: truck.id, hub: 3, round: w.round + 1, via: "order" });
    logDispatch(w, c, { kind: "reposition", t: w.t, truckId: truck.id, hub: 3, via: "order" });
    logDispatch(w, c, { kind: "passed", t: w.t, round: w.round, truckId: truck.id, loadId: l.id, limit: "region", ...p });
    logDispatch(w, c, { kind: "hand", t: w.t, truckId: truck.id, loadId: l.id, ...p });
    await withGame(g, () => {
      const lines = didLines(w, c);
      expect(lines).toHaveLength(DID_LINES);
      expect(lines[0]).toContain("ends outside your home region");
      expect(lines[1]).toContain(`ran empty to ${w.net.hubs[3]!.name}`);
      // The bid's empty miles as the entry kept them; past the owner's own figure (page batch P5, B3; since page batch P19,
      // item 3, the entry's own ownerMi) it says so, and with no load for under a day (noLoadHours), without the hours.
      expect(lines[4]).toContain(`, ${own + 110} mi empty (past your ${fdFull(own)} mi: your dispatcher looks farther by the hour while a truck has no load):`);
      expect(lines[4]).toContain("won, profit about +200 FD");
      expect(DispatcherDid({ c })).not.toBeNull();
    });
  });

  it("the notice names the hub, the round's time, the empty run's miles and cost, and the loads that pay there", async () => {
    const { g, c, truck } = await game(true);
    const w = g.w;
    const hub = (truck.hub + 5) % w.net.hubs.length;
    truck.moveNotice = { round: w.round + 1, hub, postedRound: w.round, emptyMi: 400, payingLoads: 3 };
    await withGame(g, () => {
      const run = emptyRun(w, truck, truck.hub, hub);
      expect(noticeLine(w, c, truck)).toBe(PENDING.noticeLine(w.net.hubs[hub]!.name, whenAt(w, roundT(w, w.round + 1)), run.mi, run.fd, 3, run.cash));
      expect(NoticeLine({ t: truck })).not.toBeNull();
      delete truck.moveNotice;
      expect(noticeLine(w, c, truck)).toBeNull();
    });
  });
});

describe("the month report sets the dispatcher's deliveries beside the owner's (ruling 1, rule 5)", () => {
  it("each delivery's pay-card Profit goes, in whole FD, to who booked it, and the report carries the split", async () => {
    const { g, c } = await game(true);
    const w = g.w;
    // The company's books open on its first posting.
    expect(openMonth(w, c)).not.toBeNull();
    noteDelivered(w, c.id, "dispatcher", 100.4);
    noteDelivered(w, c.id, "dispatcher", 50);
    noteDelivered(w, c.id, "owner", -20.6);
    const d = openMonth(w, c)!.delivered!;
    expect(d).toEqual({ dispatcher: { loads: 2, profitFd: 150 }, owner: { loads: 1, profitFd: -21 } });
    // The hour's books leave it alone: only deliveries move it.
    booksAfterHour(w);
    expect(openMonth(w, c)!.delivered).toEqual(d);
    const m = { ...openMonth(w, c)!, closedDay: 30, cashEnd: 0, owedEnd: 0, goodsOwedEnd: 0, payEnd: 0, loads: 0, onTime: 0, drawEnd: 0 };
    expect(monthReport(m).delivered).toEqual(d);
    // Page batch P14, item 1: the split is carried by the month card's line from the pay cards (monthCards), not a line of its own.
    expect(PENDING.monthCards("+129", 2, "+150", 1, "−21")).toBe("Your loads' pay cards add up to +129 (2 your dispatcher booked, +150; 1 you booked, −21).");
  });

  it("off: no split is kept and the report has none", async () => {
    const { g, c } = await game(false);
    for (let h = 0; h < 3; h++) g.stepHour();
    expect(openMonth(g.w, c)?.delivered).toBeUndefined();
    // The page notes deliveries only with the limits on.
    const hear = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", "hear.ts"), "utf8");
    expect(hear.slice(hear.indexOf("limitsShown(w)) {"), hear.indexOf("limitsShown(w)) {") + 1200)).toContain("noteDelivered(");
  });
});

describe("the page's starter preview is a real starter truck (item 6a)", () => {
  it("like the lessor's truck a company runs, it counts no insurance: its break-even sits under the old spec's by exactly that", async () => {
    const { g, truck } = await game(false);
    const w = g.w;
    expect(truck.lease).toBe("npc");
    expect(truck.insuranceMult).toBe(0);
    expect(STARTER_TRUCK.insuranceMult).toBe(truck.insuranceMult);
    // The hub card's count of loads that pay a starter (hubcard.ts) read the spec with insurance until now: its
    // break-even was higher by the insurance per loaded mile over the share of gross kept, so it counted fewer loads.
    const l = [...w.loads.values()].find((x) => x.status === "open" && x.equipment === "van")!;
    const hub = l.origin;
    const keep = 1 - w.cfg.costs.npcLeaseShareOfGross - settlementShare(w.cfg);
    const ins = w.cfg.insurance.baseAnnualPerTruck / w.cfg.insurance.loadedMilesPerYear;
    const d = newOwnerDispatch(w);
    const at = PLACE_OF_HUB[hub]!;
    const old = trueBreakEven(w, { ...STARTER_TRUCK, insuranceMult: 1 }, l, placeMiles(w, at, l.originPlace), placeToll(w, at, l.originPlace), d.foresightDays, d.reloadWeight);
    expect(starterBreakEven(w, hub, l)).toBeCloseTo(old - ins / keep, 9);
  });
});

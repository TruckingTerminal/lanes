import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { reachLimit, truckFloor, type Company, type StandingOrder, type Truck } from "@lanes/engine";
import type { EconomyConfig } from "@lanes/config";
import { boardRows } from "../src/board.js";
import { PENDING } from "../src/copy-pending.js";
import { hoursLabel } from "../src/format.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { floorAtRound, floorNowPct, insteadLine, limitsShown, nextThree, sheetChoice, slotOpen, switchOnOrders, RUN_AFTER_ROUNDS } from "../src/limitsui.js";
import { nextAction } from "../src/nextstep.js";
import { deliveredCash, payLine, wholeLine } from "../src/rolling.js";
import { cashTerms, reachDone, REACH_STEP_MI, setAsides, sitWays, wholeAsides, type SitWay } from "../src/sitsui.js";
import { S } from "../src/state.js";
import { truckNumber } from "../src/trucknos.js";
import { canStopRuns, stopEmptyRuns } from "../src/ui/LimitsUI.js";
import { bidByHand } from "../src/ui/SitsUI.js";
import { profitOfCard } from "../src/ui/panels/Rolling.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P1 of the dispatcher's set: the hand bid from a sat card opens its own load at the truck's reach now (B1); the
 * reach button and its toast give the owner's figure and the truck's (B2); no empty run by default, an owner's order kept
 * (C1); "Stop empty runs" (C2); one name for each set-aside (D2); the delivery's "cash +N" (D3); What now? names the first
 * Next card's load (D6); "Leave it" gives the floor as it stands for the truck (D8). Each with its switch on; off, as main.
 */
type Limits = EconomyConfig["dispatcher"]["limits"];
const withLimits = (g: TestGame, x: Partial<Limits>): void => {
  g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, ...x } } };
};
const ALL_ON: Partial<Limits> = { enabled: true, repositionPays: true, rentCredit: { enabled: true, share: 1 }, reach: { enabled: true, perDay: 1, capMult: 2 } };
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");

async function game(seed = 4_242): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P1 Freight", "oo", "LAX")!;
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
    S.boardReachOnce = null;
    if (!hadWindow) delete g0.window;
    if (!hadStore) delete g0.localStorage;
  }
};
const bidding = (c: Company, mi: number): StandingOrder[] => c.orders.map((o) => (o.kind === "bid" || o.kind === "bookNow" ? { ...o, maxDeadheadMi: mi } : o));

describe("B1: Bid by hand opens the load's own sheet by its id, the board listing to the truck's reach now", () => {
  it("an open load: its id and the truck chosen, the reach kept once for the board; a load gone: a toast, nothing opened", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    c.firstHandBidDay = 0;
    expect(g.act({ type: "set_standing_orders", orders: bidding({ ...c, orders: switchOnOrders(c.orders, { regionMi: null, margin: 0.05, cheapOut: false }) } as Company, 200) }).ok).toBe(true);
    // Sat two days: the reach is wider than the owner's 200.
    truck.sitSinceT = g.w.t - 48 * 60;
    const lim = reachLimit(g.w, c, truck)!;
    expect(lim.currentMi).toBeGreaterThan(200);
    // A load the board's list (the hand reach of 300 mi empty) leaves out is read alone by its id, as the board opens it.
    const all = boardRows(g.w, c, truck, { dest: "any", maxDh: Infinity, query: "" });
    const far = all.find((r) => r.dh > 300) ?? all[all.length - 1]!;
    expect(boardRows(g.w, c, truck, { dest: "any", maxDh: Infinity, query: "", id: far.l.id }).map((r) => r.l.id)).toEqual([far.l.id]);
    await withGame(g, () => {
      bidByHand(truck, far.l.id);
      expect(S.openLoad).toBe(far.l.id);
      expect(S.selTruck).toBe(truck.id);
      // Page batch P4, Q3: as far as the load itself when it lies past the reach, so the board lists it.
      expect(S.boardReachOnce).toEqual({ truckId: truck.id, mi: Math.ceil(Math.max(lim.currentMi, far.dh)) });
      // Gone by the press: the toast names the lane, and nothing opens.
      S.openLoad = null;
      S.boardReachOnce = null;
      far.l.status = "expired";
      bidByHand(truck, far.l.id);
      expect(S.toast).toMatchObject({ err: true });
      expect(S.toast!.text.endsWith(" is gone from the board.")).toBe(true);
      expect(S.openLoad).toBeNull();
      expect(S.boardReachOnce).toBeNull();
      bidByHand(truck, 99_999_999);
      expect(S.toast!.text).toBe(PENDING.sitBidGoneAny);
    });
    // The board: the line, the slider past 300 for that list, and a load by id only with the limits on.
    const board = src("ui", "panels", "Board.tsx");
    expect(board).toContain("PENDING.boardReachFromCard(");
    expect(board).toContain("(limitsShown(w) ? boardRows(w, c, truck, { dest: \"any\", maxDh: Infinity, query: \"\", id: S.openLoad })[0] : undefined)");
    // Page batch P9, item 2: every way's tap goes through tapWay, and Bid by hand, one tap, goes straight to wayGo's bidByHand.
    expect(src("ui", "SitsUI.tsx")).toContain('} else if (x.kind === "bid") bidByHand(t, x.loadId, x.rate);');
    // Page batch P3, H1: the owner may take them by hand as far, so the line keeps its first sentence only.
    expect(PENDING.boardReachFromCard(3, "450")).toBe("Showing loads up to 450 mi empty. That's as far as your dispatcher looks for Truck 3 right now.");
  }, 120_000);
});

describe("B2 and B3: the reach button gives the owner's new figure, its toast the truck's reach now", () => {
  it("the toast reads reachLimit on the new orders, with how long the truck has sat when it widens; every order button has its note", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    c.firstHandBidDay = 0;
    const on = switchOnOrders(c.orders, { regionMi: null, margin: 0.05, cheapOut: false });
    expect(g.act({ type: "set_standing_orders", orders: bidding({ ...c, orders: on } as Company, 150) }).ok).toBe(true);
    expect(reachLimit(g.w, c, truck)?.ownerMi).toBe(150);
    const orders = bidding(c, 250);
    // Not sat a day: the truck looks as far as the figure set.
    truck.sitSinceT = g.w.t - 2 * 60;
    expect(reachDone(g.w, c, truck, orders)).toBe(PENDING.sitReachDone("250", truckNumber(g.w, truck), "250", null));
    expect(reachDone(g.w, c, truck, orders)).toBe(`Empty miles set to 250. Truck ${truckNumber(g.w, truck)} looks 250 mi out now.`);
    // Sat 36 h: the reach is wider, and the toast says why.
    truck.sitSinceT = g.w.t - 36 * 60;
    const lim = reachLimit(g.w, { ...c, orders } as Company, truck)!;
    expect(lim.currentMi).toBeGreaterThan(250);
    const line = reachDone(g.w, c, truck, orders);
    expect(line).toContain("Empty miles set to 250.");
    expect(line).toContain(`looks ${Math.round(lim.currentMi).toLocaleString("en-US")} mi out now, wider because it has had no load for ${hoursLabel(36)}.`);
    // The button's label: the new figure and the one it replaces.
    expect(PENDING.sitReach("250", "150")).toBe("Set empty miles to 250 (now 150)");
    // B3: an order-changing way out carries its note; the button draws it as a second line.
    await withGame(g, () => {
      for (const x of sitWays(g.w, c, truck)) if (x.kind === "order") expect((x as Extract<SitWay, { kind: "order" }>).note).toBe(PENDING.sitOrderNote);
    });
    expect(PENDING.sitOrderNote).toBe("This changes your standing orders for every truck. You can change it back in the dispatcher's form.");
    expect(src("ui", "SitsUI.tsx")).toContain("<small class=\"btnnote\">{x.note}</small>");
    expect(REACH_STEP_MI).toBe(50);
    // B4: a truck not yet a day without a load reads when the reach starts to widen, from the config.
    expect(PENDING.reachNoLoad("150", "150", "soon", "300", "doubled", GAME_RUN.bookNow.desperation.idleHours)).toBe(`Looking 150 mi out for a load, in your dispatcher's rules. Once the truck has had no load for ${GAME_RUN.bookNow.desperation.idleHours} hours, it looks 150 mi farther each day, a little every hour, up to 300 mi.`);
    delete truck.sitSinceT;
  }, 120_000);
});

describe("C1: the switch-on sheet writes no empty run; an owner's own order is kept", () => {
  it("unticked by default, the order kept as it stands, the no-run line, the sheet without a tick", async () => {
    const { g, c } = await game();
    withLimits(g, ALL_ON);
    const maxMi = g.w.cfg.dispatcher.limits.emptyRun.maxMi;
    expect(sheetChoice(g.w, c).emptyRun).toBe(false);
    expect(switchOnOrders(c.orders, sheetChoice(g.w, c), maxMi).some((o) => o.kind === "reposition")).toBe(false);
    // An owner with the order (their own figures) keeps it, unchanged.
    const own: StandingOrder = { kind: "reposition", afterIdleRounds: 5, to: { openLoadsWithinMi: 320 } };
    expect(g.act({ type: "set_standing_orders", orders: [...c.orders.filter((o) => o.kind !== "reposition"), own] }).ok).toBe(true);
    const x = sheetChoice(g.w, c);
    expect(x.emptyRun).toBe(true);
    expect(switchOnOrders(c.orders, x, maxMi).filter((o) => o.kind === "reposition")).toEqual([own]);
    expect(RUN_AFTER_ROUNDS).toBe(2);
    // The sheet: no run tick, its one line for a truck with nothing in reach.
    const sheet = src("ui", "LimitsUI.tsx");
    expect(sheet).not.toContain("limits-run");
    expect(sheet).not.toContain("limitsRunTick");
    // Page batch P2, G4: the widest figure in miles, never a multiple the cap stops short of.
    expect(PENDING.limitsNoRun("300", "150")).toBe("A truck with no load in reach stays where it is until you move it or its driver heads home. Each day it sits, your dispatcher looks farther for a load, up to 300 mi empty.");
    expect(PENDING.limitsNoRun(null, null)).toBe("A truck with no load in reach stays where it is until a load turns up, you move it or its driver heads home.");
    // The form's hint under More rules keeps the run rule's words.
    expect(src("ui", "panels", "Dispatcher.tsx")).toContain("{PENDING.limitsRunHint(cashShareWords(w), runCounted(w))}");
  }, 120_000);
});

describe("C2: Stop empty runs", () => {
  it("offered with the rule and the order; it takes the order out, the notice goes, and the toast says where to turn it back on", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    const own: StandingOrder = { kind: "reposition", afterIdleRounds: 2, to: { openLoadsWithinMi: 400 } };
    expect(canStopRuns(g.w, c)).toBe(false);
    expect(g.act({ type: "set_standing_orders", orders: [...c.orders.filter((o) => o.kind !== "reposition"), own] }).ok).toBe(true);
    expect(canStopRuns(g.w, c)).toBe(true);
    // Without the rule, the dispatcher's own stuck run still moves a truck: no button.
    withLimits(g, { repositionPays: false });
    expect(canStopRuns(g.w, c)).toBe(false);
    withLimits(g, { repositionPays: true });
    truck.moveNotice = { round: g.w.round + 1, hub: (truck.hub + 3) % g.w.net.hubs.length, postedRound: g.w.round, emptyMi: 300, payingLoads: 2 };
    await withGame(g, () => {
      stopEmptyRuns(c);
      expect(S.toast?.text).toBe(PENDING.stopRunsDone);
    });
    expect(c.orders.some((o) => o.kind === "reposition")).toBe(false);
    expect(truck.moveNotice).toBeUndefined();
    expect(canStopRuns(g.w, c)).toBe(false);
    // On the truck's card under the notice, and in Needs you beside it.
    // Page batch P17, item 12: through the confirm row (TwoTap; Needs you opens it on the truck card).
    // Page batch P18, item 11: the row keyed by the card it stands in (NoticeLine's place).
    expect(src("ui", "LimitsUI.tsx")).toContain("<TwoTap t={t} x={stopRunsTap(w, c, place)} go={() => stopEmptyRuns(c)}>");
    expect(src("logic.tsx")).toContain("button: PENDING.stopRuns, run: () => askStopRuns(t, ask.key, ask.sig)");
  }, 120_000);
});

describe("D2 and D3: one name for each set-aside; the delivery's cash", () => {
  it("the sheet's terms name each part as the pay card does, and the sheet's figures add", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    expect(PENDING.cashAside("92", "run")).toBe(`92 set aside ${PENDING.paySaidRun("").trim()}`);
    expect(PENDING.cashAside("40", "repairs")).toBe(`40 set aside ${PENDING.paySaidRepairs("").trim()}`);
    expect(PENDING.cashAside("12", "insurance")).toBe(`12 set aside ${PENDING.paySaidInsurance("").trim()}`);
    expect(cashTerms(347, 0, 0, null, { runFd: 92, repairsFd: 40, insuranceFd: 0 })).toBe("the profit, plus 92 set aside for the empty run after this load, plus 40 set aside toward repairs, plus your pay 347");
    expect(PENDING.cashHeld("247")).toBe("247 held toward your own truck, still yours (see Money)");
    for (const r of boardRows(g.w, c, truck, { dest: "any", maxDh: 300, query: "" }).filter((x) => !x.block).slice(0, 6)) {
      const a = wholeAsides(setAsides(g.w, c, truck, r.l, r.dh));
      for (const v of [a.runFd, a.repairsFd, a.insuranceFd]) expect(Number.isInteger(v)).toBe(true);
    }
  }, 120_000);

  it("cash +N is the pay card's cash line, the hold apart, with or without a fee", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    const w = g.w;
    for (const r of boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).filter((x) => !x.block).slice(0, 6)) {
      const gross = r.l.bookNow * r.l.miles;
      const line = payLine(w, truck, r.l, gross, gross * 0.7, { emptyMi: 25, depositFd: truck.depositFd ?? 0 }, 90.2);
      const x = wholeLine(line);
      for (const fee of [null, { fd: 31.4 }]) {
        const card = profitOfCard(x, true) + x.draw - x.held - (x.rent ?? 0) - Math.round(fee?.fd ?? 0);
        expect(deliveredCash(line, fee)).toEqual({ cash: card, held: x.held });
      }
    }
    expect(PENDING.paidToastCash("Columbus, OH", "Dayton, OH", "+22", "247", null)).toBe("Delivered · Columbus, OH → Dayton, OH · cash +22 · 247 held toward your own truck");
    expect(PENDING.paidToastCash("Columbus, OH", "Dayton, OH", "+22", null, "Jun 30")).toBe("Delivered · Columbus, OH → Dayton, OH · cash +22 on Jun 30");
    expect(PENDING.feedDeliveredCash("Columbus", "Dayton", "1,200", "+22", "247", "Paid today.")).toBe("Delivered Columbus to Dayton: 1,200 FD, cash +22, and 247 held toward your own truck, still yours. Paid today.");
    // Only with the limits: off, the toast and the line are main's.
    const main = src("main.tsx");
    expect(main).toContain("const cashCard = limits ? deliveredCash(line, limits.fee) : null;");
    expect(main).toContain("const cashNow = truck && load && limitsShown(w) ? deliveredCash(");
  }, 120_000);
});

describe("D6: What now? names the first Next card's load", () => {
  it("with the truck's Next load cards showing, the idle step's load is the first card's; with the limits off, the best at book-now", async () => {
    const { g, c, truck } = await game();
    const off = nextAction(GAME_RUN, g.w, c);
    withLimits(g, ALL_ON);
    await withGame(g, () => {
      expect(limitsShown(g.w)).toBe(true);
      expect(slotOpen(g.w, truck)).toBe(true);
      const cards = nextThree(g.w, c, truck);
      expect(cards.length).toBeGreaterThan(0);
      const a = nextAction(g.w.cfg, g.w, c);
      if (a.kind !== "idle") throw new Error(a.kind);
      expect(a.truckId).toBe(truck.id);
      expect(a.loadId).toBe(cards[0]!.row.l.id);
    });
    if (off.kind === "idle") expect(off.profitFd).toBeGreaterThan(0);
  }, 120_000);
});

describe("D8: Leave it gives the floor as it stands now for the truck", () => {
  it("the dispatcher's own floor for the truck (truckFloor): the order's margin while fresh, eased once it has sat", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    c.firstHandBidDay = 0;
    expect(g.act({ type: "set_standing_orders", orders: switchOnOrders(c.orders, { regionMi: null, margin: 0.2, cheapOut: false }) }).ok).toBe(true);
    const probe = { origin: truck.hub, dest: truck.hub, equipment: truck.trailer } as Parameters<typeof truckFloor>[3];
    expect(floorNowPct(g.w, c, truck)).toBeCloseTo(0.2, 6);
    // Page batch P18, item 1: the floor the next round reads (the hours to it count), not now's.
    await withGame(g, () => expect(insteadLine(g.w, c, truck)).toContain(`at ${PENDING.limitsFloorWords(Math.round(floorAtRound(g.w, c, truck) * 100))} or better`));
    // Idle past bookNow.desperation.idleHours: the floor eases toward break-even, and the line reads it.
    truck.idleSinceT = g.w.t - 40 * 60;
    truck.sitSinceT = g.w.t - 40 * 60;
    c.orders = [...c.orders];
    const eased = floorNowPct(g.w, c, truck);
    expect(eased).toBeCloseTo(Math.max(0, truckFloor(g.w, c, truck, probe, 1) - 1), 9);
    expect(eased).toBeLessThan(0.2);
    await withGame(g, () => expect(insteadLine(g.w, c, truck)).toContain(`at ${PENDING.limitsFloorWords(Math.round(floorAtRound(g.w, c, truck) * 100))} or better`));
    expect(PLAYER_DISPATCHER_ORDERS.some((o) => o.kind === "floor")).toBe(true);
  }, 120_000);
});

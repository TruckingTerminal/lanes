import "./seed.js";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { applyLevers } from "@lanes/config";
import { homeOrderOf, hubMiles, resting, type Company, type StandingOrder, type Truck } from "@lanes/engine";
import { boardRows, cutsDaysOff, daysOffLeft } from "../src/board.js";
import { ROUND } from "../src/copy.js";
import { PENDING, fitsSix } from "../src/copy-pending.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { homeRunCardLine, homeRunPlan, insteadLine, nextMoveHome, wouldBidOf, wouldBookOf } from "../src/limitsui.js";
import { statusText, wallLine } from "../src/logic.js";
import { bookGo, cutDaysOffWords, handBidTap, loadGoneLine, nextBookTap, runYoursLine } from "../src/sitsui.js";
import { S } from "../src/state.js";
import { daysOffClockWords, homeMarketLine, whenAt } from "../src/windowsui.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P28 (2026-12-12): around days off. One confirm for a hand booking or bid that cuts an owner's days off, the load
 * named and the engine's account of the days; a load gone from the board said so; no days-off words for a truck back out;
 * the wall card's heading takes the look's own answer; the run home's hours from the hour days off are ordered, and the
 * empty-run order's lines not beside it; the start screen's Back / Start row in the flow at a phone's width.
 */
const here = dirname(fileURLToPath(import.meta.url));
const src = (...p: string[]): string => readFileSync(join(here, "..", "src", ...p), "utf8");
/** Every source file of the page, by its path under src. */
function allSrc(dir = join(here, "..", "src")): string[] {
  const out: string[] = [];
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) out.push(...allSrc(p));
    else if (/\.(ts|tsx)$/.test(f)) out.push(readFileSync(p, "utf8"));
  }
  return out;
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

/** The first rules, the order to book at Book now and the home rule (21 days out, 5 days off), as the player had them. */
const ORDERS: StandingOrder[] = [
  ...PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "bookNow" && o.kind !== "homeTime"),
  { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 180 },
  { kind: "homeTime", afterDays: 21, restDays: 5 },
];

/** A person's owner-operator at LAX with the dispatcher on and the player's rules. */
async function company(seed: number): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P28 Freight", "oo", "LAX")!;
  c.firstHandBidDay = 0;
  expect(g.act({ type: "set_standing_orders", orders: ORDERS }).ok).toBe(true);
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  return { g, c, truck };
}

/** The owner home on days off, as the engine leaves them a day in: home until four days on, one day off ended at home. */
function onDaysOff(g: TestGame, truck: Truck): void {
  const w = g.w;
  const d = w.staff[truck.driverId - 1]!;
  const today = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  d.homeUntilDay = today + 4;
  d.daysOffFromT = w.t;
  d.restDays = 1;
  d.awayDays = 0;
  d.wantsHome = false;
}

/** Steps the world an hour at a time until `until` holds, at most `max` hours. */
function stepUntil(g: TestGame, until: () => boolean, max = 24 * 6): void {
  for (let h = 0; h < max && !until(); h++) g.stepHour();
  expect(until()).toBe(true);
}

const DAYS_OFF_WORDS = /days off|Home time|home time|on home/;

// --- Item 1: a hand booking during days off ------------------------------------------------------------------------------

describe("P28 item 1: a hand booking or bid that cuts an owner's days off: one confirm, the load named, the engine's account", () => {
  it("the Book now row names the load and says the days off end now, the days out stay at 0, and the full rest is missed; its action says so", async () => {
    const { g, c, truck } = await company(28_101);
    const w = g.w;
    await withGame(g, () => {
      onDaysOff(g, truck);
      expect(resting(w, truck)).toBe(true);
      expect(cutsDaysOff(w, truck)).toBe(1);
      expect(w.cfg.labor.homeRun?.ownerOutEndsDaysOff).toBe(true);
      const row = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).filter((r) => !r.block)[0]!;
      const tap = nextBookTap(w, row, truck);
      const cut = cutDaysOffWords(w, truck, row.l, false)!;
      expect(tap.ask.endsWith(cut)).toBe(true);
      // The producer's amendment: a full stop stands between the question's figures and the days-off line.
      expect(tap.ask).toMatch(/[.?!] Booking /);
      expect(cut).toMatch(/^Booking .+ → .+ ends your days off now, after 1 day at home, with \d days? off left\. Your days out stay at 0 and count again from the end of today\. You'll miss the 5 days off in a row at home it takes to rest fully\. Your home rule will send you home again at 21 days out\.$/);
      expect(cut).not.toContain("won't clear");
      expect(tap.go).toBe("Book and go out");
      expect(bookGo(w, truck)).toBe("Book and go out");
      expect(tap.load?.id).toBe(row.l.id);
      // The hand bid's row: the same account, if it wins.
      const bid = handBidTap(w, row.l, truck, row.l.bookNow, "card");
      expect(bid.ask).toContain("If this bid on ");
      expect(bid.ask).toContain("wins, your days off end as the truck heads out");
      expect(bid.go).toBe("Bid and go out");
      // Not on days off: the rows as before.
      const d = w.staff[truck.driverId - 1]!;
      const until = d.homeUntilDay;
      d.homeUntilDay = null;
      expect(nextBookTap(w, row, truck).go).toBe("Book it");
      expect(handBidTap(w, row.l, truck, row.l.bookNow, "card").go).toBe("Bid");
      d.homeUntilDay = until;
      // With the engine's switch off the days off stand: the line says so.
      const cfg = w.cfg;
      w.cfg = applyLevers(cfg, { "labor.homeRun.ownerOutEndsDaysOff": false });
      expect(cutDaysOffWords(w, truck, row.l, false)).toMatch(/^Booking .+ takes the truck out during your days off\. Your days off keep running until .+, so after the load the truck waits out the rest of them wherever it ends up\.$/);
      w.cfg = cfg;
      // The booking: the engine ends the days off as the truck sets out (labor.ts ownerBackOut).
      expect(g.act({ type: "book_load", truckId: truck.id, loadId: row.l.id }).ok).toBe(true);
      expect(resting(w, truck)).toBe(false);
      expect(cutsDaysOff(w, truck)).toBeNull();
      expect(homeOrderOf(w, truck)).toMatchObject({ ordered: false, started: false, due: false, run: null });
    });
  }, 120_000);

  it("the account's other cases: no day ended at home yet, already at the home rule's days out, no home rule", () => {
    expect(PENDING.cutDaysOffLine("A → B", false, true, 0, 4, 6, 5, 21, null)).toBe("Booking A → B ends your days off now, before a full day at home, with 4 days off left. Your days out stay at 6, since no day has ended at home yet. You'll miss the 5 days off in a row at home it takes to rest fully. Your home rule will send you home again at 21 days out.");
    expect(PENDING.cutDaysOffLine("A → B", true, true, 0, null, 21, 5, 21, null)).toContain("You're already at your home rule's limit of 21 days out, so it can order days off again.");
    expect(PENDING.cutDaysOffLine("A → B", false, true, 5, null, 0, 5, null, null)).toBe("Booking A → B ends your days off now, after 5 days at home. Your days out stay at 0 and count again from the end of today.");
    for (const s of [PENDING.cutDaysOffLine("Fort Lauderdale, FL → Rancho Cucamonga, CA", true, true, 1, 3, 0, 5, 21, null)]) expect(s).not.toContain("\u2014");
  });

  it("no second sheet: no path opens the old days-off confirm, and each Book now and bid row's action is the booking or bid itself", () => {
    const all = allSrc().join("\n");
    expect(all).not.toContain("withDaysOffWarning");
    expect(all).not.toContain("cutDaysOffItem");
    expect(src("ui", "panels", "Board.tsx")).toContain('<TwoTap key="book" t={truck} x={nextBookTap(w, r, truck, "sheet")} go={() => void book()}>');
    expect(src("ui", "panels", "Loads.tsx")).toContain('go={() => act({ type: "book_load", truckId: truck.id, loadId: l.id }, ROUND.toastBooked)}>');
    expect(ROUND.toastBooked).toMatch(/\.$/);
    expect(src("ui", "LimitsUI.tsx")).toContain("<TwoTap t={t} x={nextBookTap(w, x.row, t)} go={book}>");
    expect(src("sitsui.ts")).toContain("if (x.kind === \"book\") return { ask: bookAsk(w, { ...x.row, profitBook: x.profitFd }, t), go: bookGo(w, t) };");
  });

  it("a load gone from the board while its row or sheet stood open says so; one this company holds does not", async () => {
    const { g, c, truck } = await company(28_102);
    const w = g.w;
    await withGame(g, () => {
      const rows = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).filter((r) => !r.block);
      const a = rows[0]!.l;
      const b = rows[1]!.l;
      expect(loadGoneLine(w, a.id, "A → B", c.id)).toBeNull();
      a.status = "assigned";
      a.carrierId = c.id + 1;
      expect(loadGoneLine(w, a.id, "A → B", c.id)).toBe("A → B is gone from the board: another carrier took it, or it closed. Nothing was booked.");
      a.carrierId = c.id;
      expect(loadGoneLine(w, a.id, "A → B", c.id)).toBeNull();
      w.loads.delete(b.id);
      expect(loadGoneLine(w, b.id, null, c.id)).toBe("That load is gone from the board: another carrier took it, or it closed. Nothing was booked.");
    });
    // Where it is said: the load sheet that loses its load, a row that closes or whose button goes, a way's Book now row.
    expect(src("ui", "panels", "Board.tsx")).toContain("const gone = S.openLoad !== null ? loadGoneLine(w, S.openLoad, null, c.id, false) : null;");
    const sits = src("ui", "SitsUI.tsx");
    // A load the dispatcher booked for this truck while the row stood open is said in place of "gone" (sitsui bookedUnderLine).
    expect(sits).toContain("if (same(open) && !live) {\n      if (!sayBookedUnder(open!, x.load, true)) sayGoneTap(x, ownerIdOf(t.id));");
    expect(sits).toContain("if (same(S.tapConfirm) && !sayBookedUnder(S.tapConfirm!, x.load, false)) sayGoneTap(x, ownerIdOf(t.id));");
    expect(sits).toContain("if (mine(S.tapConfirm) && !sayBookedUnder(S.tapConfirm!, wayLoad(S.tapConfirm!), false)) sayGoneWay(S.tapConfirm, c.id);");
  }, 120_000);
});

// --- Item 2: after going back out -----------------------------------------------------------------------------------------

describe("P28 item 2: a truck back out from days off reads as a working truck", () => {
  it("the owner home on days off books by hand; at the booking, on the way and at the delivery nothing says days off or Home time", async () => {
    const { g, c, truck } = await company(28_201);
    const w = g.w;
    await withGame(g, () => {
      onDaysOff(g, truck);
      expect(statusText(truck)).toMatch(/^Home time/);
      // A load that delivers in another town, as the player's did.
      const row = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).filter((r) => !r.block && hubMiles(w, r.l.dest, c.homeHub) > w.cfg.map.nearbyRadiusMi).sort((x, y) => x.l.miles - y.l.miles)[0]!;
      expect(g.act({ type: "book_load", truckId: truck.id, loadId: row.l.id }).ok).toBe(true);
      const read = (when: string): void => {
        expect(resting(w, truck), when).toBe(false);
        expect(statusText(truck), when).not.toMatch(DAYS_OFF_WORDS);
        expect(daysOffLeft(w, truck), when).toBeNull();
        expect(daysOffClockWords(w, c, truck), when).toBeNull();
        expect(homeMarketLine(w, c, truck), when).toBeNull();
        expect(homeRunCardLine(w, c, truck), when).toBeNull();
        expect(insteadLine(w, c, truck), when).not.toMatch(/on days off|days off are ordered|days off already ordered/);
        expect(wouldBidOf(w, c, truck)?.skip ?? null, when).not.toBe("daysOff");
      };
      read("at the booking");
      stepUntil(g, () => truck.status === "loaded", 24 * 2);
      read("on the way");
      stepUntil(g, () => truck.loadId === null || truck.loadId !== row.l.id, 24 * 4);
      read("at the delivery");
    });
  }, 120_000);
});

// --- Item 3: the wall card's heading and the look ------------------------------------------------------------------------

describe("P28 item 3: the wall card's heading takes the engine's answer for the next look", () => {
  it("where the look books a load, the heading names it and the hour; else as before", async () => {
    const { g, c, truck } = await company(28_301);
    const w = g.w;
    await withGame(g, () => {
      const b = wouldBookOf(w, c, truck);
      expect(b).not.toBeNull();
      if (b) {
        const l = w.loads.get(b.loadId)!;
        const line = wallLine(truck);
        expect(line).toContain(`at ${whenAt(w, b.lookT)}`);
        expect(line).toContain(`your dispatcher books `);
        expect(l.status).toBe("open");
        expect(line).not.toContain("pays at Book now");
      }
    });
    expect(PENDING.stuckLookBooks(1, "Fort Pierce", "Sat 18:00", true, "Brandon, FL → Florence, AL")).toBe("Truck 1 is idle at Fort Pierce. As things stand, at Sat 18:00, before the bids, your dispatcher books Brandon, FL → Florence, AL at Book now.");
    expect(PENDING.stuckLookBooks(1, "Fort Pierce", "Sat 16:00", false, "Brandon, FL → Florence, AL")).toBe("Truck 1 is idle at Fort Pierce. As things stand, at Sat 16:00 your dispatcher books Brandon, FL → Florence, AL at Book now.");
    // Read before the forms that say nothing pays at Book now.
    const logic = src("logic.tsx");
    expect(logic.indexOf("PENDING.stuckLookBooks(")).toBeGreaterThan(0);
    expect(logic.indexOf("PENDING.stuckLookBooks(")).toBeLessThan(logic.indexOf("PENDING.stuckBidsReach("));
  }, 120_000);
});

// --- Item 4: days off ordered and no load ---------------------------------------------------------------------------------

describe("P28 item 4: days off ordered and no load", () => {
  it("from the hour they are ordered, an idle truck away from home is told when the run home is posted and goes; the empty-run order's line is not beside it", async () => {
    const { g, c, truck } = await company(28_401);
    const w = g.w;
    await withGame(g, () => {
      // A long load out of LAX, delivered far from home.
      const row = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).filter((r) => !r.block).sort((x, y) => y.l.miles - x.l.miles)[0]!;
      expect(g.act({ type: "book_load", truckId: truck.id, loadId: row.l.id }).ok).toBe(true);
      // The dispatcher off for the stand, so the truck stands idle where it delivers.
      expect(g.act({ type: "set_standing_orders", orders: ORDERS.filter((o) => o.kind !== "bid" && o.kind !== "bookNow") }).ok).toBe(true);
      stepUntil(g, () => truck.status === "idle", 24 * 8);
      expect(g.act({ type: "set_standing_orders", orders: ORDERS }).ok).toBe(true);
      expect(hubMiles(w, truck.hub, c.homeHub)).toBeGreaterThan(w.cfg.fatigue.homeward.deadheadWithinMi);
      for (const id of [truck.driverId]) w.staff[id - 1]!.wantsHome = true;
      const plan = homeRunPlan(w, c, truck)!;
      expect(plan).not.toBeNull();
      expect(plan.postT).not.toBeNull();
      expect(plan.postT!).toBeLessThan(plan.runT);
      const line = homeRunCardLine(w, c, truck)!;
      expect(line).toContain(`The run is posted at ${whenAt(w, plan.postT!)}.`);
      expect(line).toContain(whenAt(w, plan.runT));
      expect(line).toContain("runs home empty");
      expect(fitsSix(line)).toBe(true);
      expect(nextMoveHome(w, c, truck)).toBe(true);
      expect(runYoursLine(w, c, truck)).toBeNull();
    });
    // The cards that carry it, and the run button's note on a notice left unsaid beside the run home.
    expect(src("ui", "panels", "Fleet.tsx").split("homeRunCardLine(w, ownerOf(t), t) ?").length).toBe(3);
    expect(src("ui", "SitsUI.tsx")).toContain("{homeRunCardLine(w, c, t) ? <p class=\"small homerun\">{homeRunCardLine(w, c, t)}</p> : null}");
    expect(src("sitsui.ts")).toContain("const posted = emptyRunShown(w) && !nextMoveHome(w, c, t) ? repositionNotice(w, t) : null;");
  }, 120_000);

  it("on the run home with days off ordered, the Leave-it line says no bid until the days off end, as the engine reads the truck at home", async () => {
    const { g, c, truck } = await company(28_402);
    const w = g.w;
    await withGame(g, () => {
      const row = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).filter((r) => !r.block).sort((x, y) => y.l.miles - x.l.miles)[0]!;
      expect(g.act({ type: "book_load", truckId: truck.id, loadId: row.l.id }).ok).toBe(true);
      expect(g.act({ type: "set_standing_orders", orders: ORDERS.filter((o) => o.kind !== "bid" && o.kind !== "bookNow") }).ok).toBe(true);
      stepUntil(g, () => truck.status === "idle", 24 * 8);
      expect(g.act({ type: "set_standing_orders", orders: ORDERS }).ok).toBe(true);
      expect(g.act({ type: "send_home", truckId: truck.id }).ok).toBe(true);
      expect(truck.status).toBe("repositioning");
      expect(w.cfg.labor.dueHomePlan?.enabled).toBe(true);
      // Every hour of the run: never "bids at … only if it has not arrived"; where the round reads it, homeNone.
      for (let h = 0; h < 24 * 3 && truck.status === "repositioning"; h++) {
        const line = insteadLine(w, c, truck);
        expect(line).not.toContain("only if the truck isn't home by then");
        expect(line).toContain("Your dispatcher won't bid for this truck until the days off end.");
        const ans = wouldBidOf(w, c, truck);
        if (ans && ans.skip !== "notFree") expect(ans.skip).toBe("homeNone");
        g.stepHour();
      }
    });
    expect(PENDING.insteadHomeDeliveryEnds(5)).toBe("If you leave it, the 5 days off already ordered start when this load delivers at home, unless a load is booked ahead first. Your dispatcher won't bid for this truck until the days off end.");
  }, 120_000);
});

// --- Item 5: the start screen at a phone's width ---------------------------------------------------------------------------

describe("P28 item 5: the start screen's Back / Start row at a phone's width", () => {
  it("sits in the flow after the last field, not pinned over it", () => {
    const html = readFileSync(join(here, "..", "src", "page.html"), "utf8");
    const phone = html.slice(html.indexOf("@media (max-width: 899px) {"));
    expect(phone).toContain(".namingform .row.pinned { position: static; }");
    expect(html).not.toContain(".namingform { padding-bottom: 72px; }");
    expect(src("ui", "ChooseHub.tsx")).toContain('<div class="row pinned">');
  });
});

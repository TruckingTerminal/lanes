import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { emptyRunCost, homewardFrom, hubMiles, logDispatch, nearestPayingLoad, nextRoundT, noLoadFor, placeEndsInRegion, placeOfHub, regionRadiusMi, whySits, type Company, type StandingOrder, type Truck } from "@lanes/engine";
import { fdFull } from "../src/format.js";
import type { EconomyConfig } from "@lanes/config";
import { boardRows } from "../src/board.js";
import { PENDING } from "../src/copy-pending.js";
import { DH_CAP, DH_CAP_LIMITS, formOf, ordersFrom, REPO_MI } from "../src/dispatcherform.js";
import { GAME_CONFIG, PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { cashShareWords, didLines, emptyRunShown, homeRunPlan, noticeFate, noticeLine, placeWithState, regionChoices, roundHH, RUN_AFTER_ROUNDS, runCounted, sheetChoice, switchOnOrders, wouldBidOf } from "../src/limitsui.js";
import { idleHours, idleLabel, idleTitle, idleWhy, satTitle, satTruck } from "../src/logic.js";
import { emptyRun } from "../src/rolling.js";
import { paysFrom } from "../src/exits.js";
import { losingWhat, payingInReach, reachIdleLine, REACH_STEP_MI, setAsides, sheetCashLine, sitFigure, sitWays, type SitWay } from "../src/sitsui.js";
import { S, truckNo } from "../src/state.js";
import { whenAt } from "../src/windowsui.js";
import { off027 } from "./off027.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * The page's side of the dispatcher's batch D (the director's rulings 2, 3, 5, 6 and 7 of 2026-12-08): the log read from
 * its entries alone, the notice as posted, the empty-run tick and its order, one idle clock, the idle reasons and the ways
 * out by reason, and the load sheet's cash estimate naming its set-aside. Each shows only with its switch on for the world;
 * with the limits off the page is as before.
 */
type Limits = EconomyConfig["dispatcher"]["limits"];
const withLimits = (g: TestGame, x: Partial<Limits>): void => {
  g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, ...x } } };
};
const ALL_ON: Partial<Limits> = { enabled: true, repositionPays: true, rentCredit: { enabled: true, share: 1 }, reach: { enabled: true, perDay: 1, capMult: 2 } };
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");

/** `cfg`: off027() for a test of the page as it was before ruleset 0.27.0 turned the dispatcher's switches on live. */
async function game(seed = 4_242, cfg?: EconomyConfig): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, cfg ?? GAME_RUN);
  const c = g.join("Page Two Freight", "oo", "LAX")!;
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  return { g, c, truck };
}
const withGame = async <T,>(g: TestGame, run: () => T | Promise<T>): Promise<T> => {
  S.game = g as never;
  try {
    return await run();
  } finally {
    S.game = null;
  }
};
/** The limits on, the region and the floor over break-even as given (a share: 5 is +500%), the first bid by hand behind the company. */
async function sitting(pct: number, region: number | null = null, more: Partial<Limits> = {}): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const x = await game();
  withLimits(x.g, { enabled: true, ...more });
  x.c.firstHandBidDay = 0;
  const keep = PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "floor" && o.kind !== "region");
  const orders: StandingOrder[] = [...keep, { kind: "floor", breakEvenPlusPct: pct }, { kind: "region", radiusMi: region }];
  expect(x.g.act({ type: "set_standing_orders", orders }).ok).toBe(true);
  return x;
}
/** Ways out come in the ruling's order: the owner's move on the load, then the order change, then the run; never more than three. */
const inOrder = (ways: SitWay[]): void => {
  expect(ways.length).toBeLessThanOrEqual(3);
  const rank = (x: SitWay) => (x.kind === "book" || x.kind === "bid" ? 0 : x.kind === "order" ? 1 : 2);
  for (let i = 1; i < ways.length; i++) expect(rank(ways[i]!)).toBeGreaterThan(rank(ways[i - 1]!));
};

describe("with the limits off the page is as before", () => {
  it("the old clock, no ways out, no new form fields, the empty miles capped at 150", async () => {
    const { g, c, truck } = await game(4_242, off027(GAME_RUN));
    await withGame(g, () => {
      expect(emptyRunShown(g.w)).toBe(false);
      truck.idleSinceT = g.w.t - 30 * 60;
      truck.sitSinceT = g.w.t - 70 * 60;
      expect(idleHours(truck)).toBeCloseTo(30, 0);
      expect(idleTitle(truck)).toBe(`Truck ${truckNo(truck.id)} has been idle ${idleLabel(truck)} at ${g.w.net.places[truck.place]!.name}`);
      expect(sitWays(g.w, c, truck)).toEqual([]);
      expect(sitFigure(g.w, truck)).toBeNull();
      delete truck.sitSinceT;
    });
    // The sheet has no run tick, and the form writes the reposition order at 400 and the empty miles at most 150.
    expect("emptyRun" in sheetChoice(g.w, c)).toBe(false);
    const f = { ...formOf(PLAYER_DISPATCHER_ORDERS), repo: true, repoMi: 650, dh: 400 };
    const out = ordersFrom(f, true, PLAYER_DISPATCHER_ORDERS);
    expect(out.find((o) => o.kind === "reposition")).toEqual({ kind: "reposition", afterIdleRounds: 2, to: { openLoadsWithinMi: REPO_MI } });
    expect(out.find((o) => o.kind === "bid")).toMatchObject({ maxDeadheadMi: DH_CAP });
  }, 120_000);
});

describe("the log reads from its entries alone (ruling 2; the review's E3 and E4)", () => {
  it("lanes with states, a lost bid's winner and what beat it, a floor pass, each notice step and a run's miles, the same a day later", async () => {
    const { g, c, truck } = await game();
    const w = g.w;
    withLimits(g, ALL_ON);
    const [a, b] = [placeOfHub(1), placeOfHub(2)];
    const lane = `${placeWithState(w, a)} → ${placeWithState(w, b)}`;
    const p = { rate: 4.76, breakEven: 4.1, netFd: 120, fromPlace: a, toPlace: b };
    const gone = 9_999_999; // a load the world no longer holds
    const hub = (i: number) => placeWithState(w, placeOfHub(i));
    logDispatch(w, c, { kind: "bid", t: w.t, round: w.round, truckId: truck.id, loadId: gone, order: 0, atFloor: false, result: "lost", lostTo: { companyId: 1, rate: 4.06, name: "Trujillo & Sons", why: "nearer" }, dhMi: 237, ...p });
    logDispatch(w, c, { kind: "passed", t: w.t, round: w.round, truckId: truck.id, loadId: gone, limit: "floor", floorRate: 4.2, ...p, rate: 3.92 });
    logDispatch(w, c, { kind: "notice", step: "post", t: w.t, truckId: truck.id, hub: 3, round: w.round + 1, via: "order", dueT: w.t + 720, emptyMi: 684, costFd: 890, payingLoads: 4 });
    logDispatch(w, c, { kind: "notice", step: "repost", t: w.t, truckId: truck.id, hub: 4, round: w.round + 2, via: "order", dueT: w.t + 1440, emptyMi: 782, costFd: 1020, payingLoads: 2, was: { hub: 3, cause: "loads" } });
    logDispatch(w, c, { kind: "reposition", t: w.t, truckId: truck.id, hub: 4, via: "order", emptyMi: 782 });
    const [lines, no] = await withGame(g, () => [didLines(w, c), truckNo(truck.id)] as const);
    const when = whenAt(w, w.t);
    expect(lines).toEqual([
      PENDING.didMovedMi(when, no, hub(4), "782"),
      // Page batch P2, G2: each notice step with the run's figure as the entry kept it (its cost here: no cashFd kept).
      PENDING.didNoticeRepost(when, no, hub(3), "no load there pays this truck now", hub(4), whenAt(w, w.t + 1440), { fd: "1,020", cash: false }),
      PENDING.didNoticePost(when, no, hub(3), whenAt(w, w.t + 720), { fd: "890", cash: false }),
      PENDING.didPassedFloor(when, no, lane, "3.92", "4.20"),
      // Page batch P15, item 4: lost to a lower rate over the floor: what priced it.
      PENDING.didBid(when, no, lane, "4.76", "lost to Trujillo & Sons at 4.06/mi with a truck closer to the pickup", ", 237 mi empty") + PENDING.didOverFloorPlain, // page batch P17, item 8(b): the plain words, the entry alone
    ]);
    // Page batch P16, item 2: a planned run, which goes only if a load there still pays then.
    expect(lines[1]).toBe(`${when} · Truck ${no} won't go to ${hub(3)}: no load there pays this truck now. Your dispatcher planned an empty run to ${hub(4)} at ${whenAt(w, w.t + 1440)} instead, about 1,020 FD. It goes only if a load there still pays then.`);
    expect(lines[3]).toBe(`${when} · Truck ${no} passed ${lane}: it would have bid 3.92 a mile, under your floor of 4.20`);
    // A day later, with the rounds run and the orders changed, every line reads the same.
    const t0 = w.t;
    const r0 = w.round;
    const o0 = c.orders;
    w.t += 1_440;
    w.round += 2;
    c.orders = c.orders.filter((o) => o.kind !== "bid");
    try {
      const later = await withGame(g, () => didLines(w, c));
      expect(later.map((s) => s.slice(s.indexOf(" · ")))).toEqual(lines.map((s) => s.slice(s.indexOf(" · "))));
    } finally {
      w.t = t0;
      w.round = r0;
      c.orders = o0;
    }
  }, 120_000);

  it("a withdrawal gives its cause; an entry from before the fields were kept still draws in the old words", async () => {
    const { g, c, truck } = await game();
    const w = g.w;
    withLimits(g, ALL_ON);
    logDispatch(w, c, { kind: "notice", t: w.t, truckId: truck.id, hub: 3, round: w.round + 1, via: "order" });
    logDispatch(w, c, { kind: "reposition", t: w.t, truckId: truck.id, hub: 3, via: "order" });
    logDispatch(w, c, { kind: "notice", step: "withdraw", cause: "paysHere", t: w.t, truckId: truck.id, hub: 5, round: w.round + 1, via: "order", dueT: w.t + 720, emptyMi: 300, costFd: 400, payingLoads: 1 });
    logDispatch(w, c, { kind: "notice", step: "withdraw", cause: "cash", t: w.t, truckId: truck.id, hub: 5, round: w.round + 1, via: "order", dueT: w.t + 720, emptyMi: 300, costFd: 400, payingLoads: 1 });
    const [lines, no] = await withGame(g, () => [didLines(w, c), truckNo(truck.id)] as const);
    expect(lines[0]).toContain(`won't run empty to ${placeWithState(w, placeOfHub(5))}: the run costs more than ${cashShareWords(w)} of your cash.`);
    expect(lines[1]).toContain(": a load in reach pays now.");
    expect(lines[2]).toBe(PENDING.didMoved(whenAt(w, w.t), no, w.net.hubs[3]!.name));
    expect(lines[3]).toContain("move posted to");
  }, 120_000);
});

describe("the notice as posted (ruling 2)", () => {
  it("its own frozen figures, never re-priced; a re-post says the plan changed and why; without them, the old line", async () => {
    const { g, c, truck } = await game();
    const w = g.w;
    withLimits(g, ALL_ON);
    const hub = (truck.hub + 5) % w.net.hubs.length;
    truck.moveNotice = { round: w.round + 1, hub, postedRound: w.round, emptyMi: 684.4, payingLoads: 4, dueT: w.t + 720, costFd: 890.2, via: "order" };
    await withGame(g, () => {
      const line = noticeLine(w, c, truck)!;
      // Page batch P2, G3: the count as it stands now (the run button's own, exits.ts paysFrom), not the 4 frozen at posting.
      const now = paysFrom(w, c, truck, hub)!;
      const pay = `${now} ${now === 1 ? "load there pays" : "loads there pay"}`;
      // The live run test counts none of the run (0.27.0, emptyRun.paysShare 0), so the line never says "even after the run".
      // Page batch P16, item 2: where the engine's test fails as things stand (noticeFate), the plan and that it won't run,
      // with the same frozen figures; never "Runs".
      const fate = noticeFate(w, c, truck);
      const wont = (changed: string | null) => PENDING.noticeWontRun(placeWithState(w, placeOfHub(hub)), whenAt(w, w.t + 720), "684", "890", false, fate!.cause!, cashShareWords(w), whenAt(w, nextRoundT(w)), fate!.then, changed);
      if (fate?.cause) expect(line).toBe(wont(null));
      else expect(line).toBe(`This truck runs empty to ${placeWithState(w, placeOfHub(hub))} at ${whenAt(w, w.t + 720)} unless a load turns up or you step in: 684 mi, costing about 890 FD. ${pay} this truck.`);
      expect(line).toContain("684 mi");
      // Not re-priced: the run's own price now is another figure, and the line keeps the posted one.
      expect(Math.round(emptyRun(w, truck, truck.hub, hub).costFd)).not.toBe(890);
      logDispatch(w, c, { kind: "notice", step: "repost", t: w.t, truckId: truck.id, hub, round: w.round + 1, via: "order", dueT: w.t + 720, emptyMi: 684.4, costFd: 890.2, payingLoads: 4, was: { hub: 3, cause: "loads" } });
      if (fate?.cause) expect(noticeLine(w, c, truck)).toBe(wont(`no load at ${placeWithState(w, placeOfHub(3))} pays this truck anymore`));
      else expect(noticeLine(w, c, truck)).toBe(`The plan changed: no load at ${placeWithState(w, placeOfHub(3))} pays this truck anymore. The truck now runs empty to ${placeWithState(w, placeOfHub(hub))} at ${whenAt(w, w.t + 720)} unless a load turns up or you step in: 684 mi, costing about 890 FD. ${pay} this truck.`);
      // An as-built notice (no frozen figures): the old line, priced by the page.
      truck.moveNotice = { round: w.round + 1, hub, postedRound: w.round };
      expect(noticeLine(w, c, truck)).toContain("unless you book or bid");
      delete truck.moveNotice;
    });
    // On every card that speaks for the idle truck: the Ways out rows (the truck card's no-card branch and the wall card),
    // the Next load cards, the idle card and the sat card.
    // Page batch P18, item 11: each NoticeLine names the card it stands in, for its own confirm row.
    expect(src("ui", "WaysOut.tsx")).toContain("<NoticeLine t={t} place={place} />");
    expect(src("ui", "LimitsUI.tsx")).toContain("<NoticeLine t={t} />");
    expect(src("ui", "SitsUI.tsx")).toContain('<NoticeLine t={t} place="sat" />');
    expect(src("ui", "panels", "Fleet.tsx").match(/<NoticeLine t=\{t\} place="(wall|idle)" \/>/g)?.length).toBe(2);
  }, 120_000);

  it("every empty run the page prices is the engine's emptyRunCost", async () => {
    const { g, truck } = await game();
    for (const to of [3, 7, 11]) {
      const r = emptyRun(g.w, truck, truck.hub, to);
      const e = emptyRunCost(g.w, truck, truck.hub, to);
      expect(r.costFd).toBe(e.costFd);
      expect(r.parts).toEqual(e.parts);
      expect(r.mi).toBe(Math.round(e.mi).toLocaleString("en-US"));
    }
  }, 120_000);
});

describe("the empty run's tick and order (ruling 3)", () => {
  it("the sheet writes no run by default (page batch P1, C1); with the order kept, up to emptyRun.maxMi; the hint reads the cash share", async () => {
    const { g, c } = await game();
    withLimits(g, ALL_ON);
    const x = sheetChoice(g.w, c);
    expect(x.emptyRun).toBe(false);
    const maxMi = g.w.cfg.dispatcher.limits.emptyRun.maxMi;
    expect(switchOnOrders(c.orders, x, maxMi).some((o) => o.kind === "reposition")).toBe(false);
    const on = switchOnOrders(c.orders, { ...x, emptyRun: true }, maxMi);
    expect(on.filter((o) => o.kind === "reposition")).toEqual([{ kind: "reposition", afterIdleRounds: RUN_AFTER_ROUNDS, to: { openLoadsWithinMi: maxMi } }]);
    expect(RUN_AFTER_ROUNDS).toBe(2);
    expect(switchOnOrders(c.orders, { ...x, emptyRun: false }, maxMi).some((o) => o.kind === "reposition")).toBe(false);
    expect(g.act({ type: "set_standing_orders", orders: on }).ok).toBe(true);
    // Saved with the order, the sheet keeps it; saved without, none.
    expect(sheetChoice(g.w, c).emptyRun).toBe(true);
    expect(g.act({ type: "set_standing_orders", orders: switchOnOrders(c.orders, { ...x, emptyRun: false }, maxMi) }).ok).toBe(true);
    expect(sheetChoice(g.w, c).emptyRun).toBe(false);
    // The live hint (0.27.0: a fifth of your cash, and the run test counts none of the run).
    expect(PENDING.limitsRunHint(cashShareWords(g.w), runCounted(g.w))).toBe("It only goes where a load pays this truck, never for more than a fifth of your cash, and it tells you first.");
    withLimits(g, { emptyRun: { ...g.w.cfg.dispatcher.limits.emptyRun, cashShare: null } });
    expect(PENDING.limitsRunHint(cashShareWords(g.w))).toBe("It only goes where a load pays this truck even after the run, and it tells you first.");
    // The run test counting the whole run (the base config's emptyRun): "even after the run", at a tenth.
    withLimits(g, { emptyRun: { paysShare: 1, cashShare: 0.1, maxMi: 400 } });
    expect(runCounted(g.w)).toBe(true);
    expect(PENDING.limitsRunHint(cashShareWords(g.w), runCounted(g.w))).toBe("It only goes where a load pays this truck even after the run, never for more than a tenth of your cash, and it tells you first.");
    // The run test counting less than the whole run (emptyRun.paysShare under 1): no line says "even after the run".
    withLimits(g, { emptyRun: { paysShare: 0, cashShare: 0.2, maxMi: 800 } });
    expect(runCounted(g.w)).toBe(false);
    expect(PENDING.limitsRunHint(cashShareWords(g.w), runCounted(g.w))).toBe("It only goes where a load pays this truck, never for more than a fifth of your cash, and it tells you first.");
    expect(PENDING.noticeRuns("Dallas, TX", "Fri 06:00", "210", "271", 2, null, false)).toBe("This truck runs empty to Dallas, TX at Fri 06:00 unless a load turns up or you step in: 210 mi, costing about 271 FD. 2 loads there pay this truck.");
    // Page batch P6, A6: the run button's name, its facts on a second line.
    expect(PENDING.sitRunName("Dallas, TX")).toBe("Run empty to Dallas, TX");
    expect(PENDING.sitRunFacts("210", "271", 1, false)).toBe("210 mi · about 271 FD · 1 load there pays this truck");
    for (const [file, call] of [["limitsui.ts", "changed, runCounted(w), n.cashFd !== undefined)"], ["sitsui.ts", "best.payingLoads, runCounted(w), r.cash, r.time)"], ["ui/panels/Dispatcher.tsx", "cashShareWords(w), runCounted(w))"]] as const) expect(src(...file.split("/"))).toContain(call);
    // The form's run miles stop where its empty miles do.
    expect(ordersFrom({ ...formOf(PLAYER_DISPATCHER_ORDERS), repo: true, repoMi: 9_000 }, true, c.orders, true, true).find((o) => o.kind === "reposition")).toMatchObject({ to: { openLoadsWithinMi: DH_CAP_LIMITS } });
    // The limits on without repositionPays: no run choice.
    withLimits(g, { repositionPays: false });
    expect("emptyRun" in sheetChoice(g.w, c)).toBe(false);
  }, 120_000);

  it("the form under More rules reads and writes the order's miles; the empty miles go past 150 with the limits on", async () => {
    const orders = switchOnOrders(PLAYER_DISPATCHER_ORDERS, { regionMi: 600, margin: 0.05, cheapOut: false, emptyRun: true }, 400);
    const f = formOf(orders);
    expect(f.repo).toBe(true);
    expect(f.repoMi).toBe(400);
    const back = ordersFrom({ ...f, repoMi: 600, repoRounds: 3, dh: 450 }, true, orders, true, true);
    expect(back.find((o) => o.kind === "reposition")).toEqual({ kind: "reposition", afterIdleRounds: 3, to: { openLoadsWithinMi: 600 } });
    expect(back.find((o) => o.kind === "bid")).toMatchObject({ maxDeadheadMi: 450 });
    expect(ordersFrom({ ...f, dh: 5_000 }, true, orders, true, true).find((o) => o.kind === "bid")).toMatchObject({ maxDeadheadMi: DH_CAP_LIMITS });
    expect(ordersFrom({ ...f, repo: false }, true, orders, true, true).some((o) => o.kind === "reposition")).toBe(false);
    // The form's words and the off line.
    const panel = src("ui", "panels", "Dispatcher.tsx");
    expect(panel).toContain("{PENDING.runFormLead}");
    expect(panel).toContain("<p class=\"muted small runoff\">{PENDING.runFormOff}</p>");
    expect(PENDING.runFormOff).toBe("When this is off, a truck with no load stays where it is, and its card offers you the run.");
  });
});

describe("one idle clock (ruling 5)", () => {
  it("the idle card, Needs you and the sat card read no load for, across an empty move; the sat card waits a round where the truck stands", async () => {
    const { g, c, truck } = await sitting(5, null, { reach: { enabled: true, perDay: 1, capMult: 2 } });
    const w = g.w;
    await withGame(g, () => {
      // Arrived 2 h ago from an empty move; no load for 50 h.
      truck.idleSinceT = w.t - 2 * 60;
      truck.sitSinceT = w.t - 50 * 60;
      expect(noLoadFor(w, truck)!.hours).toBeCloseTo(50, 6);
      expect(idleHours(truck)).toBeCloseTo(50, 6);
      expect(idleTitle(truck)).toBe(PENDING.idleNoLoad(`Truck ${truckNo(truck.id)}`, placeWithState(w, truck.place), idleLabel(truck)));
      expect(idleTitle(truck)).toContain(": no load for 2 d 2 h");
      truck.idleRounds = 0;
      expect(satTruck(truck)).toBe(false);
      truck.idleRounds = 1;
      expect(satTruck(truck)).toBe(true);
      expect(satTitle(truck)).toBe(`Truck ${truckNo(truck.id)}: no load for 2 d 2 h, now at ${placeWithState(w, truck.place)}`);
      truck.sitSinceT = w.t - 47 * 60;
      expect(satTruck(truck)).toBe(false);
      // The reach line's three forms.
      truck.sitSinceT = w.t - 10 * 60;
      expect(reachIdleLine(w, c, truck)).toBe(`Looking 150 mi out for a load, in your dispatcher's rules. Once the truck has had no load for ${w.cfg.bookNow.desperation.idleHours} hours, it looks 150 mi farther each day, a little every hour, up to 300 mi.`);
      truck.sitSinceT = w.t - 36 * 60;
      expect(reachIdleLine(w, c, truck)).toBe("Looking 225 mi out for a load. That's the 150 mi in your dispatcher's rules, plus 150 mi for each day with no load after the first, added by the hour, up to 300 mi.");
      truck.sitSinceT = w.t - 60 * 60;
      expect(reachIdleLine(w, c, truck)).toBe("Looking 300 mi out for a load. That's the 150 mi in your dispatcher's rules, widened as far as it goes.");
      delete truck.sitSinceT;
    });
    const logic = src("logic.tsx");
    expect(logic).toContain("text: satTruck(t) ? satTitle(t) : limitsShown(w) ? idleTitle(t) : NEEDS.idle(");
    expect(src("ui", "panels", "Fleet.tsx")).toContain("title={idleTitle(t)}");
  }, 120_000);
});

describe("the idle reasons (ruling 6) and the ways out by reason (ruling 7)", () => {
  it("bids losing: the count that pays, the newest lost bid's figures in the three wordings, and its two ways out", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    const why0 = whySits(w, truck);
    expect(why0.load).not.toBeNull();
    // A load in reach made to pay the truck at its ceiling: the dispatcher's bids are what lose. Page batch P5, B1: its Book
    // now made red, so its way is the bid.
    why0.load!.ceiling = 50;
    why0.load!.bookNow = 0.5;
    // Page batch P6, B1: the card names the engine's first bid, so the board holds this load alone.
    for (const [id, x] of w.loads) if (x.status === "open" && id !== why0.load!.id) w.loads.delete(id);
    c.orders = [...c.orders];
    const why = whySits(w, truck);
    expect(why.limit).toBeNull();
    truck.idleSinceT = w.t - 30 * 60;
    await withGame(g, () => {
      const ans = wouldBidOf(w, c, truck)!;
      const n = ans.bids.length;
      expect(n).toBe(1);
      const trailer = "dry van";
      const hh = roundHH(w, ans.roundT);
      const from = placeWithState(w, why0.load!.originPlace);
      const to = placeWithState(w, why0.load!.destPlace);
      const none = sitFigure(w, truck)!;
      // Page batch P4, U3; P5, B1; P6, B1: the dispatcher bids at the next round as the board stands; the named load loses at
      // Book now and covers its costs from a bid of its break-even.
      expect(none.startsWith(`As things stand, your dispatcher bids on ${from} → ${to} at ${hh}. That load loses `)).toBe(true);
      expect(none).toMatch(/ at Book now \(0\.50\/mi\) and makes money only if the bid is over its break-even of \d+\.\d\d\/mi\.$/);
      const [a, b] = [placeOfHub(1), placeOfHub(2)];
      const lane = `${placeWithState(w, a)} → ${placeWithState(w, b)}`;
      const lost = { kind: "bid" as const, t: w.t, round: w.round, truckId: truck.id, loadId: 9_999_999, order: 0, atFloor: false, result: "lost" as const, rate: 4.76, breakEven: 4, netFd: 50, fromPlace: a, toPlace: b };
      logDispatch(w, c, { ...lost, lostTo: { companyId: 1, rate: 4.06, name: "Trujillo & Sons", why: null } });
      // Page batch P14, item 2: the bid's entry not at the floor, then what the owner can do (losingWhat).
      expect(sitFigure(w, truck)).toBe(PENDING.sitLosing(n, trailer, hh, from, to, "4.76", lane, "Trujillo & Sons", "4.06", null, false, losingWhat(c)));
      expect(sitFigure(w, truck)).toContain(`:00. Its bids are losing. Its last bid was 4.76 a mile on ${lane}; Trujillo & Sons won at 4.06.`);
      logDispatch(w, c, { ...lost, rate: 4.9, lostTo: { companyId: 1, rate: 5.2, name: "Trujillo & Sons", why: "nearer" } });
      // Page batch P16, item 10(d): a carrier that bid more won: said so, with the award rule.
      expect(sitFigure(w, truck)).toContain("Trujillo & Sons won at 5.20, above your 4.90: loads are awarded on rate, the carrier's record, its home market and how close its truck is, and this carrier won with a truck closer to the pickup.");
      logDispatch(w, c, { ...lost, rate: 5 });
      expect(sitFigure(w, truck)).toContain("; no carrier took it.");
      // "It has sat out N bidding rounds" goes with the limits on.
      expect(idleWhy(truck).why).toBe(sitFigure(w, truck));
      expect(src("ui", "panels", "Fleet.tsx")).toContain("{limits ? (");
      const ways = sitWays(w, c, truck);
      inOrder(ways);
      expect(ways[0]).toMatchObject({ kind: "bid", loadId: why.load!.id, label: PENDING.sitBid(placeWithState(w, why.load!.originPlace), placeWithState(w, why.load!.destPlace)) });
      expect(ways.some((x) => x.kind === "order")).toBe(false);
    });
  }, 120_000);

  it("due home with every load in reach held by the home rules: the card says so, not that nothing is in reach", async () => {
    const { g, c, truck } = await sitting(5);
    const w = g.w;
    // Home is far from where the truck stands, and its driver wants home: only loads toward home.
    c.homeHub = w.net.hubs.findIndex((_, j) => hubMiles(w, truck.hub, j) > 1_500);
    expect(c.homeHub).toBeGreaterThanOrEqual(0);
    w.staff[truck.driverId - 1]!.wantsHome = true;
    // No load on the board is toward home: the ones that are leave it.
    for (const l of w.loads.values()) if (l.status === "open" && homewardFrom(w, c, truck.hub, l)) l.status = "expired";
    c.orders = [...c.orders];
    const why = whySits(w, truck);
    expect(why.limit).toBe("nothing");
    expect(why.home?.rule).toBe("homeward");
    expect(why.home!.held).toBeGreaterThan(0);
    await withGame(g, () => {
      // Page batch P18, item 3: due home outside the home radius, the card says when the home rule runs the truck home.
      const plan = homeRunPlan(w, c, truck);
      expect(sitFigure(w, truck)).toBe(plan && !plan.job ? PENDING.sitHomeRun(whenAt(w, plan.runT), plan.mi, plan.fd) : PENDING.sitHomeOnly("dry van", fdFull(w.cfg.map.nearbyRadiusMi)));
      expect(payingInReach(w, c, truck)).toBe(0);
    });
    // Not due home, the same board: the card reads the loads again.
    w.staff[truck.driverId - 1]!.wantsHome = false;
    c.orders = [...c.orders];
    expect(whySits(w, truck).home).toBeUndefined();
    await withGame(g, () => expect(sitFigure(w, truck)).not.toBe(PENDING.sitHomeOnly("dry van", fdFull(w.cfg.map.nearbyRadiusMi))));
  }, 120_000);

  it("the floor: the shortfall is the engine's, never 0.00, and the line's figures add; margin offers the floor to break-even", async () => {
    const { g, c, truck } = await sitting(5);
    const w = g.w;
    const why = whySits(w, truck);
    expect(why.limit === "margin" || why.limit === "breakEven").toBe(true);
    const line = sitFigure(w, truck)!;
    // Page batch P6, A1: the ceiling a mile and the trip's FD at it (the engine's profit at the ceiling), no floor a mile.
    const p = Math.round(why.profitAtCeilingFd);
    expect(line).toContain(`${p < 0 ? `loses ${fdFull(-p)} FD even at its ceiling of` : `makes +${fdFull(p)} FD at its ceiling of`} ${(Math.floor(why.load!.ceiling * 100 + 1e-6) / 100).toFixed(2)}/mi`);
    expect(line).not.toContain("short of your floor");
    expect(line).toContain(placeWithState(w, why.load!.originPlace));
    const ways = sitWays(w, c, truck);
    inOrder(ways);
    if (why.limit === "margin") {
      const o = ways.find((x) => x.kind === "order") as Extract<SitWay, { kind: "order" }>;
      expect(o.change).toBe("floor");
      expect(o.label).toBe("Set floor to break-even (now +500%) · it can take loads that only cover costs");
      expect(g.act({ type: "set_standing_orders", orders: o.orders }).ok).toBe(true);
      expect(c.orders.find((x) => x.kind === "floor")).toMatchObject({ breakEvenPlusPct: 0 });
    } else {
      const o = ways.find((x) => x.kind === "order");
      if (o) expect((o as Extract<SitWay, { kind: "order" }>).change).toBe("cheapOut");
    }
    // The run: the run test's best hub with its count, else the first way out.
    const run = ways.find((x) => x.kind === "run");
    if (run && run.kind === "run") expect(run.label.startsWith("Run empty to ")).toBe(true);
  }, 120_000);

  it("the region: the reason names how far from home it ends; the way out widens to the smallest region that takes the load in", async () => {
    const { g, c, truck } = await sitting(0, 0);
    const w = g.w;
    const why = whySits(w, truck);
    if (why.limit !== "region") return; // nothing ends outside a region of 0 on this board
    expect(sitFigure(w, truck)).toContain(`and your home region stops at 0 mi.`);
    const ways = sitWays(w, c, truck);
    inOrder(ways);
    const o = ways.find((x) => x.kind === "order") as Extract<SitWay, { kind: "order" }>;
    expect(o.change).toBe("region");
    expect(g.act({ type: "set_standing_orders", orders: o.orders }).ok).toBe(true);
    const r = regionRadiusMi(w, c);
    // Page batch P4c: the choices follow the config's default (limitsui.ts regionChoices).
    const choices = regionChoices(w);
    expect(choices).toContain(r);
    // Page batch P4b: the region on towns, the truck's to the delivery's (region.ts), as the widen choice reads it.
    expect(placeEndsInRegion(w, c, truck.place, why.load!.destPlace)).toBe(true);
    // The smallest that takes it in: the one before it would not.
    const i = choices.indexOf(r);
    if (i > 0 && choices[i - 1] !== null) {
      const orders = c.orders.map((x) => (x.kind === "region" ? { kind: "region" as const, radiusMi: choices[i - 1]! } : x));
      expect(g.act({ type: "set_standing_orders", orders }).ok).toBe(true);
      expect(placeEndsInRegion(w, c, truck.place, why.load!.destPlace)).toBe(false);
    }
  }, 120_000);

  it("nothing in reach: the way out raises the owner's empty miles to the nearest load that pays, rounded up to 50", async () => {
    const n = await sitting(0);
    const bare = n.g.w.net.places.findIndex((p, i) => i !== n.truck.place && p.market === n.truck.hub && ![...n.g.w.loads.values()].some((l) => l.originPlace === i));
    n.truck.place = bare;
    // The widest empty-mile figure at which nothing is in reach of the bare town (0 always is).
    let reach = 0;
    for (const mi of [0, 10, 20, 40, 60, 80]) {
      const keep = n.c.orders.map((o) => (o.kind === "bid" || o.kind === "bookNow" ? { ...o, maxDeadheadMi: mi } : o));
      expect(n.g.act({ type: "set_standing_orders", orders: keep }).ok).toBe(true);
      if (whySits(n.g.w, n.truck).limit !== "nothing") break;
      reach = mi;
    }
    const keep = n.c.orders.map((o) => (o.kind === "bid" || o.kind === "bookNow" ? { ...o, maxDeadheadMi: reach } : o));
    expect(n.g.act({ type: "set_standing_orders", orders: keep }).ok).toBe(true);
    expect(whySits(n.g.w, n.truck).limit).toBe("nothing");
    const ways = sitWays(n.g.w, n.c, n.truck);
    inOrder(ways);
    const near = nearestPayingLoad(n.g.w, n.truck);
    const o = ways.find((x) => x.kind === "order") as Extract<SitWay, { kind: "order" }> | undefined;
    if (near) {
      const mi = Math.ceil(near.emptyMi / REACH_STEP_MI) * REACH_STEP_MI;
      expect(o?.label).toBe(`Set empty miles to ${mi} (now ${reach})`);
      expect(o?.orders.find((x) => x.kind === "bid")).toMatchObject({ maxDeadheadMi: mi });
    } else expect(o).toBeUndefined();
    expect(ways.some((x) => x.kind === "book" || x.kind === "bid")).toBe(false);
  }, 120_000);

  it("the idle card from 24 h and the sat card offer the same ways out", () => {
    expect(src("logic.tsx")).toContain("if (sit) return { why: sit, fixes: [<SitWays t={t} />] };");
    expect(src("ui", "SitsUI.tsx")).toContain("<SitWays t={t} />");
    expect(src("ui", "panels", "Fleet.tsx")).toContain("<SitWays t={t} />");
    expect(src("page.html")).toContain(".satways .btn { width: 100%; min-height: 40px;");
  });
});

describe("the load sheet's cash estimate names its set-aside (the producer's read of page batch 1)", () => {
  it("the set-aside is a term when over 0, and the sentence's figures add to its total", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    const rows = boardRows(g.w, c, truck, { dest: "any", maxDh: 300, query: "" }).filter((r) => !r.block).slice(0, 6);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      const line = sheetCashLine(g.w, c, truck, r)!;
      // Page batch P1, D2: each part named as the pay card's board-said line names it.
      const a = setAsides(g.w, c, truck, r.l, r.dh);
      if (Math.round(a.runFd) >= 1) expect(line).toContain(`, plus ${Math.round(a.runFd).toLocaleString("en-US")} set aside for the empty run after this load`);
      if (Math.round(a.repairsFd) >= 1) expect(line).toContain(`, plus ${Math.round(a.repairsFd).toLocaleString("en-US")} set aside toward repairs`);
      expect(line).not.toContain("later costs");
      // Total = the sheet's profit + each "plus" − each "less", in whole FD.
      const nums = (s: string) => [...s.matchAll(/(plus|minus|,| and) (?:your pay )?([\d,]+)/g)].map((m) => ({ sign: m[1] === "plus" ? 1 : -1, v: Number(m[2]!.replace(/,/g, "")) }));
      const [head, terms] = [line.slice(0, line.indexOf(":")), line.slice(line.indexOf(":") + 1)];
      const total = Number(head.replace(/[^\d−]/g, "").replace("−", "-"));
      let sign = 1;
      let sum = Math.round(r.profitBook);
      for (const part of terms.split(/(?=, plus |, minus | and )/)) {
        if (part.startsWith(", plus ")) sign = 1;
        else if (part.startsWith(", minus ")) sign = -1;
        const v = nums(part)[0];
        if (v) sum += sign * v.v;
      }
      expect(sum).toBe(total);
    }
  }, 120_000);
});

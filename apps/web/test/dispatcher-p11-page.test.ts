import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { EQUIPMENT, freeOf, homeCallOffOn, placeLegMiles, placeOfHub, planIndex, type Company, type Load, type StandingOrder, type Truck } from "@lanes/engine";
import type { EconomyConfig } from "@lanes/config";
import { BOARD } from "../src/copy.js";
import { WINDOWS } from "../src/copy-windows.js";
import { PENDING } from "../src/copy-pending.js";
import { PENDING_RULES } from "../src/copy-pending-rules.js";
import { fdFull, profitSigned } from "../src/format.js";
import { GAME_CONFIG, PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { operationsPages } from "../src/guide/operations.js";
import { hubFacts, marketLine, marketWord } from "../src/hubcard.js";
import { hubWithState, nextThree, placeWithState, roundHH, wouldBidOf } from "../src/limitsui.js";
import { wallFarther, wallLine } from "../src/logic.js";
import { nightStop, shoulderPointerShown } from "../src/rolling.js";
import {
  afterHomeTap,
  homeMinimumDue,
  askStands,
  boardSaidLine,
  fixTap,
  homeDaysOf,
  nextBookTap,
  ownerReturnTap,
  queuedJob,
  refurbTap,
  rentTap,
  returnLeaseTap,
  riderTap,
  runTap,
  tapAsk,
  tenderTap,
  wallReachMi,
  type BoardSaid,
} from "../src/sitsui.js";
import { act, S } from "../src/state.js";
import { truckNumber } from "../src/trucknos.js";
import { setTapConfirm } from "../src/ui/SitsUI.js";
import { haulSubject, ordersWait, walkProgress, walkSteps } from "../src/walkthrough.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P11 of the dispatcher's set (2026-12-10): 1 every button that commits a truck or spends cash takes P9's second
 * tap; 2 the idle line names whose reach, and the wall card the load past it; 3 the queued trip home names the job it
 * follows; 4 the night tick's name leads, and the shoulder line points to it; 5 the market note and the load sheet's market
 * line; 6 the pay card on a phone; 7 Julia's four conditions; 8 the lease clause in two sentences; 9 small things. Levers
 * set in the test, not read from live.ts.
 */
type Limits = EconomyConfig["dispatcher"]["limits"];
const withLimits = (g: TestGame, x: Partial<Limits>): void => {
  g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, ...x } } };
};
const REACH = { enabled: true, perDay: 1, capMult: 5, capMi: 800 };
const ALL_ON: Partial<Limits> = { enabled: true, repositionPays: true, rentCredit: { enabled: true, share: 1 }, reach: REACH };
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");
const count = (s: string, x: string): number => s.split(x).length - 1;

async function game(seed = 5_353): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P11 Freight", "oo", "LAX")!;
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  return { g, c, truck };
}
/** The page's state on the test world, with a browser's timer and media query (toasts and the card read them). */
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
/** The dispatcher on, inside the limits, its floor at break-even, the region anywhere and its empty miles at `emptyMi`. */
async function sitting(seed?: number, emptyMi = 180): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const x = await game(seed);
  withLimits(x.g, ALL_ON);
  x.c.firstHandBidDay = 0;
  const keep = PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "floor" && o.kind !== "region").map((o) => (o.kind === "bid" || o.kind === "bookNow" ? { ...o, maxDeadheadMi: emptyMi } : o));
  const orders: StandingOrder[] = [...keep, { kind: "floor", breakEvenPlusPct: 0 }, { kind: "region", radiusMi: null }];
  expect(x.g.act({ type: "set_standing_orders", orders }).ok).toBe(true);
  return x;
}
/** The truck standing idle at a town far from its home hub (Dallas, from Los Angeles). */
function away(g: TestGame, truck: Truck): number {
  const hub = g.w.net.hubs.findIndex((h) => h.id === "DAL");
  truck.hub = hub;
  truck.place = placeOfHub(hub);
  expect(truck.status).toBe("idle");
  return hub;
}
/** A load from `from` (a place) to a neighbouring market of `hub`, open, at these figures. */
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
/** What changes in the world when a button does its work: the company's trucks, their crews, cash and the loads it holds. */
const stateOf = (g: TestGame, c: Company): string => {
  const w = g.w;
  const trucks = (w.trucksByCompany.get(c.id) ?? []).map((t) => ({ id: t.id, status: t.status, hub: t.hub, target: t.targetHub ?? null, load: t.loadId, next: t.nextLoadId ?? null, defects: t.defects, homeAfter: t.homeAfter ?? null, trailer: t.trailer, driver: t.driverId, co: t.coDriverId }));
  const crew = w.staff.filter((s) => s.companyId === c.id).map((s) => ({ id: s.id, truck: s.truckId ?? null, wantsHome: s.wantsHome, place: s.lastPlace ?? null }));
  const loads = [...w.loads.values()].filter((l) => l.carrierId === c.id).map((l) => ({ id: l.id, status: l.status, truck: l.truckId }));
  return JSON.stringify({ trucks, crew, loads, cash: w.ledger.balance(`co:${c.id}`) });
};
/** The press, through R6's card where it shows (confirmSpend), as the one tap did before. */
const pressed = (run: () => void): void => {
  run();
  const card = S.confirm as { run?: () => void } | null;
  if (card?.run) {
    card.run();
    S.confirm = null;
  }
};

describe("1: every button that commits a truck or spends cash takes P9's second tap", () => {
  it("one tap changes nothing; the second does what the one tap did (twin worlds): Return lease, Fix, Send to, Send home after this run, Home time after this run", async () => {
    type Case = { name: string; ready: (g: TestGame, c: Company, t: Truck) => void; ask: (g: TestGame, c: Company, t: Truck) => ReturnType<typeof fixTap>; go: (g: TestGame, c: Company, t: Truck) => void };
    const toHub = (g: TestGame, id: string): number => g.w.net.hubs.findIndex((h) => h.id === id);
    const cases: Case[] = [
      {
        name: "Return lease",
        ready: (g, c, t) => {
          // A truck leased from the lessor (the start's own truck is the NPC lease, which has no Return lease), past its term.
          t.lease = "lessor";
          t.leasedDay = -1_000;
        },
        ask: (g, c, t) => returnLeaseTap(g.w, t),
        go: (g, c, t) => act({ type: "return_lease", truckId: t.id }, "Lease returned"),
      },
      {
        name: "Fix",
        ready: (g, c, t) => {
          t.defects = 3;
        },
        ask: (g, c, t) => fixTap(g.w, t),
        go: (g, c, t) => act({ type: "fix_defects", truckId: t.id }, "Defects fixed"),
      },
      {
        name: "Send to",
        ready: () => undefined,
        ask: (g, c, t) => runTap(g.w, { hub: toHub(g, "PHX"), mi: "370", fd: "300", cash: true }),
        go: (g, c, t) => pressed(() => act({ type: "reposition_truck", truckId: t.id, hubId: "PHX" }, "Sent")),
      },
      {
        name: "Send home after this run",
        ready: (g, c, t) => {
          expect(g.act({ type: "reposition_truck", truckId: t.id, hubId: "PHX" }).ok).toBe(true);
        },
        ask: (g, c, t) => afterHomeTap(g.w, c, t, "work", homeDaysOf(g.w, c)),
        go: (g, c, t) => act({ type: "send_home", truckId: t.id, work: true }, PENDING_RULES.homeAfterWorkToast, "truck:sendHome"),
      },
      {
        name: "Home time after this run",
        ready: (g, c, t) => {
          expect(g.act({ type: "reposition_truck", truckId: t.id, hubId: "PHX" }).ok).toBe(true);
        },
        ask: (g, c, t) => afterHomeTap(g.w, c, t, "days", homeDaysOf(g.w, c)),
        go: (g, c, t) => act({ type: "send_home", truckId: t.id }, "Queued", "truck:sendHome"),
      },
    ];
    for (const k of cases) {
      const a = await sitting(5_454);
      const b = await sitting(5_454);
      k.ready(a.g, a.c, a.truck);
      k.ready(b.g, b.c, b.truck);
      // Before page batch P11: the button's one tap.
      await withGame(b.g, () => k.go(b.g, b.c, b.truck));
      await withGame(a.g, () => {
        const x = k.ask(a.g, a.c, a.truck);
        const before = stateOf(a.g, a.c);
        setTapConfirm(tapAsk(a.truck, x));
        expect(stateOf(a.g, a.c), k.name).toBe(before);
        expect(askStands(S.tapConfirm, a.truck, x)).toBe(true);
        // Cancel (the row's Cancel and Escape call the same): the first step, nothing done.
        setTapConfirm(null);
        expect(askStands(S.tapConfirm, a.truck, x)).toBe(false);
        expect(stateOf(a.g, a.c), k.name).toBe(before);
        // A figure that moves (a round passing): the first step.
        setTapConfirm(tapAsk(a.truck, x));
        a.g.w.round += 1;
        expect(askStands(S.tapConfirm, a.truck, k.ask(a.g, a.c, a.truck)), k.name).toBe(false);
        a.g.w.round -= 1;
        expect(askStands(S.tapConfirm, a.truck, k.ask(a.g, a.c, a.truck)), k.name).toBe(true);
        // The second tap: the action the one tap had.
        k.go(a.g, a.c, a.truck);
      });
      expect(stateOf(a.g, a.c), k.name).toBe(stateOf(b.g, b.c));
    }
  }, 600_000);

  it("Return lease's words rest on the engine: the deposit back, the crew stays on, can't be undone", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    truck.lease = "lessor";
    await withGame(g, () => {
      const x = returnLeaseTap(w, truck);
      expect(x.go).toBe("Return lease");
      expect(x.ask.startsWith(`Return Truck ${truckNumber(w, truck)}'s lease? It goes back to the lessor`)).toBe(true);
      expect(x.ask.endsWith(" It can't be undone.")).toBe(true);
      if (truck.depositFd > 0.5) expect(x.ask).toContain(`Its ${fdFull(truck.depositFd)} FD deposit comes back to cash.`);
      expect(x.ask).not.toContain("—");
    });
    expect(PENDING.returnLeaseConfirm(1, "you", "2,400")).toBe("Return Truck 1's lease? It goes back to the lessor, and you stay on with no truck. Its 2,400 FD deposit comes back to cash. It can't be undone.");
    expect(PENDING.returnLeaseConfirm(2, "Ana", null, true)).toBe("Return Truck 2's lease? It goes back to the lessor, and Ana stays on with no truck. Your trailer goes with it and comes off your books. It can't be undone.");
    expect(PENDING.returnLeaseConfirm(2, "Ana and Bo", null)).toContain("and Ana and Bo stay on with no truck.");
    // A truck leased in from another player (playerLeases.ts endPlayerLease): the weeks left of its term from cash.
    expect(PENDING.ownerReturnConfirm(3, "Ana", "1,200")).toBe("Return Truck 3 to its owner? The rest of the lease's minimum term, 1,200 FD, comes from cash. Ana stays on with no truck. It can't be undone.");
    expect(PENDING.ownerReturnConfirm(3, "you", null)).toBe("Return Truck 3 to its owner? You stay on with no truck. It can't be undone.");
    expect(ownerReturnTap(w, { ...truck, leaseMinUntilDay: 0, leaseWeekFd: 500 }).go).toBe("Return it");
    // The engine: the deposit back to cash; the crew kept by the company; the truck retired, so no minimum billed for it.
    truck.leasedDay = -1_000;
    const cash0 = w.ledger.balance(`co:${c.id}`);
    const deposit = truck.depositFd;
    const crew = [truck.driverId, truck.coDriverId].filter((id) => id > 0);
    expect(g.act({ type: "return_lease", truckId: truck.id }).ok).toBe(true);
    expect(truck.status).toBe("retired");
    expect(Math.round(w.ledger.balance(`co:${c.id}`) - cash0)).toBe(Math.round(deposit));
    for (const id of crew) expect(w.staff[id - 1]!.companyId).toBe(c.id);
  }, 120_000);

  it("each new row's words: Book now on the Next load card, the after-this-run pair, Fix, the rider, a run, Rent, a tender", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    const l = loadFrom(g, truck, truck.hub, {});
    await withGame(g, () => {
      const card = nextThree(w, c, truck)[0]!;
      expect(card.row.l.id).toBe(l.id);
      const book = nextBookTap(w, card.row);
      expect(book.ask).toBe(`Book it? ${placeWithState(w, l.originPlace)} → ${placeWithState(w, l.destPlace)} · ${fdFull(card.row.dh)} mi empty · profit ${profitSigned(card.row.profitBook)}`);
      expect(book.go).toBe("Book it");
      // A red Book now says so in the row, as the idle card's named load does.
      expect(PENDING.sitConfirmBook("A", "B", "0", "−40")).toBe("Book it? A → B · 0 mi empty · Book now would be 40 in the red");
      truck.defects = 2;
      expect(fixTap(w, truck).ask).toBe(`Fix 2 defects? ${fdFull(2 * w.cfg.safety.maintenance.fixFdPerDefect)} FD from cash`);
      expect(fixTap(w, truck).go).toBe("Fix");
      truck.defects = 0;
      const hub = w.net.hubs.findIndex((h) => h.id === "PHX");
      const run = runTap(w, { hub, mi: "370", fd: "300", cash: true });
      expect(run.ask).toBe(`Send it to ${hubWithState(w, hub)}? 370 mi empty · about 300 FD from cash`);
      expect(run.go).toBe("Run empty");
      // Two on the page at once (the truck card's and the ways-out list's) never open together.
      expect(runTap(w, { hub, mi: "370", fd: "300", cash: true }, "exit").key).not.toBe(run.key);
      expect(riderTap(w, { id: 7, name: "Ana" }, { from: "Denver", time: "1 day", fare: "120" }).ask).toBe("Send Ana from Denver? 1 day · 120 FD from cash");
      expect(riderTap(w, { id: 7, name: "Ana", owner: true }, { from: "Denver", time: "1 day", fare: "120" }).ask).toBe("Send yourself from Denver? 1 day · 120 FD from cash");
      const rent = rentTap(w, "reefer", "reefer");
      expect(rent.ask).toBe(`Rent a reefer? ${fdFull(w.cfg.assets.rental.weeklyFd.reefer)} FD per week from cash, ${w.cfg.assets.rental.minWeeks} ${w.cfg.assets.rental.minWeeks === 1 ? "week" : "weeks"} minimum`);
      expect(refurbTap(w, { id: 3, type: "reefer" }).ask).toBe(`Refurbish the reefer? ${fdFull(w.cfg.assets.trailer.refurbFd.reefer)} FD from cash · in the shop for a day`);
      // A yard trailer's row is keyed to its stand-in, never a truck's.
      setTapConfirm(tapAsk({ id: -3 }, refurbTap(w, { id: 3, type: "reefer" })));
      expect(askStands(S.tapConfirm, truck, refurbTap(w, { id: 3, type: "reefer" }))).toBe(false);
      setTapConfirm(null);
      expect(tenderTap(w, truck, l).ask).toBe(`Accept it? Truck ${truckNumber(w, truck)} takes ${w.net.places[l.originPlace]!.name} → ${w.net.places[l.destPlace]!.name} at your contract rate`);
      // The after-this-run pair: the job's end and miles home, and the queued line's own rule with the days off.
      const hw = w.cfg.fatigue.homeward;
      const days = homeDaysOf(w, c);
      const off = afterHomeTap(w, c, truck, "days", days);
      // Page batch P13, item 3: for a leased truck whose days off run past the week's close, the minimum still due.
      const due = homeMinimumDue(w, truck, freeOf(w, truck).run.t + days * w.cfg.time.gameMinutesPerDay);
      // Page batch P16, item 8: in the button's words.
      expect(off.ask).toBe(`Head home after this ${truck.loadId !== null ? "load" : "run"} for ${days} ${days === 1 ? "day" : "days"} off? On a load toward home, or empty once it's within ${hw.deadheadWithinMi.toLocaleString("en-US")} mi or waits ${hw.deadheadAfterRounds / w.cfg.time.boardRoundHours.length} days.${due ? ` ${due}` : ""} ${homeCallOffOn(w, c) ? "You can call it off until the days off start." : "You can't call it off later."}`);
      // Page batch P13, item 6: the close reads "Once set, it can't be called off."; the run's cost is P13's own test.
      expect(PENDING.afterHomeConfirm("Phoenix", "370")).toBe("Run it home after this run, then keep working? It runs home empty once a job ends with no load booked ahead: from Phoenix about 370 mi. You can't call it off later.");
      expect(PENDING.afterHomeConfirm(null, null)).toBe("Run it home after this run, then keep working? It runs home empty once a job ends with no load booked ahead. You can't call it off later.");
    });
  }, 120_000);

  it("where each row sits: the truck card, the ways-out list, What now?, Needs you, the Next load card and the yard", () => {
    const fleet = src("ui", "panels", "Fleet.tsx");
    expect(fleet).toContain('<TwoTap t={t} x={afterHomeTap(w, c, t, "work", days)} go={() => act({ type: "send_home", truckId: t.id, work: true }, PENDING_RULES.homeAfterWorkToast, "truck:sendHome")}>');
    expect(fleet).toContain('<TwoTap t={t} x={afterHomeTap(w, c, t, "days", days)} go={() => act({ type: "send_home", truckId: t.id }, PENDING.homeTimeQueuedToast(');
    expect(fleet).toContain('<TwoTap t={t} x={returnLeaseTap(w, t)} go={() => act({ type: "return_lease", truckId: t.id }, "Lease returned")}>');
    expect(fleet).toContain('<TwoTap t={t} x={fixTap(w, t)} go={() => act({ type: "fix_defects", truckId: t.id }, "Defects fixed")}>');
    expect(fleet).toContain("<TwoTap t={t} x={riderTap(w, rider.s, rideWords(w, rider.s, t))} go={() => act({ type: \"send_driver\", staffId: rider.s.id, truckId: t.id }");
    // Page batch P13, item 9: with the list's own count of loads that pay there.
    expect(fleet).toContain("<TwoTap t={t} x={runTap(w, { hub, mi: r.mi, fd: r.fd, cash: r.cash, pays: runs.find((x) => x.i === hub)?.pays ?? null })} go={(ev) => sendEmptyPress(t, hub, ev)}>");
    expect(src("ui", "WaysOut.tsx")).toContain('<TwoTap t={t} x={e.home ? exitHomeTap(w, e) : runTap(w, e, "exit")} go={(ev) => takeExit(t, e, ev)}>');
    const now = src("ui", "WhatNow.tsx");
    expect(now).toContain('tap: { t: lt, x: { ...returnLeaseTap(w, lt), key: "now:lease:return" } }');
    expect(now).toContain('tap: { t, x: runTap(w, { hub: a.hub, mi: run.mi, fd: run.fd, cash: run.cash }, "now") }');
    expect(now).toContain('tap: { t, x: first.home ? exitHomeTap(w, first) : runTap(w, first, "now") }');
    const logic = src("logic.tsx");
    expect(logic).toContain("tap: needTap(t, fixTap(w, t))");
    expect(logic).toContain("tap: needTap(truck, tenderTap(w, truck, l))");
    expect(logic).toContain('tap: needTap(t, idle ? homeTap(w, c, t, "days", days) : afterHomeTap(w, c, t, "days", days))');
    expect(logic).toContain('<TwoTap t={t} x={{ ...fixTap(w, t), key: "attn:fix" }}');
    const top = src("ui", "TopBar.tsx");
    expect(top).toContain("<TwoTap");
    // A row's Escape (ConfirmRow calls preventDefault) closes the row, not the Needs you list (nor the company list or the
    // speed picker, which close on Escape the same way).
    expect(count(top, 'e.key === "Escape" && !e.defaultPrevented && setOpen(false)')).toBe(3);
    // Page batch P12, items 1 and 5: with the truck, so the row says its wait for a load ready later.
    expect(src("ui", "LimitsUI.tsx")).toContain("<TwoTap t={t} x={nextBookTap(w, x.row, t)} go={book}>");
    const yard = src("ui", "panels", "Yard.tsx");
    expect(yard).toContain("<TwoTap t={t} x={rentTap(w, rentType, name(rentType))} go={() => act({ type: \"rent_trailer\", truckId: t.id, trailer: rentType }");
    expect(yard).toContain('<TwoTap t={t} x={ownerReturnTap(w, t)} go={() => act({ type: "return_lease", truckId: t.id }, "Back to its owner")}>');
    expect(yard).toContain('<TwoTap t={{ id: -tr.id }} x={refurbTap(w, tr)} go={() => act({ type: "refurbish_trailer", trailerId: tr.id }, "In the shop for a day")}>');
    // The idle reason's own run with the limits off (logic.tsx): the run's figures, its action the one tap's.
    expect(logic).toContain('<TwoTap t={t} x={runTap(w, { hub: best.i, mi: r.mi, fd: r.fd, cash: r.cash }, "why")} go={() => act({ type: "reposition_truck", truckId: t.id, hubId: best.h.id }, TRUCK.sentEmpty, "truck:sendEmpty")}>');
    // The return card answers through What now?'s own button, so it takes the rows above.
    expect(src("ui", "ReturnCard.tsx")).toContain("<AnswerButton view={next} done={close} />");
  });

  it("the buttons the rule doesn't cover are still one tap", () => {
    const fleet = src("ui", "panels", "Fleet.tsx");
    // Park, Back on the road, Take off sale, Keep the load, Swap trailer, Save: an onClick of their own, no TwoTap.
    for (const k of ["park_truck", "unpark_truck", "unlist_truck"]) {
      const i = fleet.indexOf(`type: "${k}"`);
      if (i < 0) continue;
      const before = fleet.slice(Math.max(0, i - 200), i);
      expect(before, k).toContain("onClick");
      expect(before, k).not.toContain("<TwoTap");
    }
    // Page batch P18, item 2: Defaults asks first (its confirm row); page batch P20, item 10: so does turning the
    // dispatcher off; nothing else on the form does.
    expect(count(src("ui", "panels", "Dispatcher.tsx"), "<TwoTap")).toBe(2);
    expect(src("ui", "panels", "Dispatcher.tsx")).toContain('key: "dispatcher:off"');
    expect(src("ui", "panels", "Dispatcher.tsx")).toContain("x={defaultsTap(w, c)}");
  });
});

describe("2: the idle line names whose reach; the wall card names a load past it", () => {
  it("limits on with a bid, with none, limits off; the Farther line with a load past the reach that pays, and one that doesn't", async () => {
    const { g, c, truck } = await sitting(5_555, 180);
    const w = g.w;
    clearBoard(g);
    await withGame(g, () => {
      const n = truckNumber(w, truck);
      const place = w.net.places[truck.place]!.name;
      // Nothing on the board: nothing pays within the reach, the reach named (the figure the reach line gives now).
      truck.idleSinceT = w.t - 30 * 60;
      const mi = fdFull(wallReachMi(w, c, truck));
      // Page batch P15, item 1: with the engine's answer read and no bid in it, the round's hour and that it holds no load.
      const hh = (): string | null => {
        const a = wouldBidOf(w, c, truck);
        return a && a.skip === null && a.bids.length === 0 ? roundHH(w, a.roundT) : null;
      };
      expect(wallLine(truck)).toBe(PENDING.stuckPaysReach(n, place, mi, hh()));
      expect(wallLine(truck)).toBe(`Truck ${n} is idle at ${place}. Nothing within your dispatcher's ${mi} mi pays.${hh() ? ` The next round is at ${hh()}. As things stand, your dispatcher has no load to bid on.` : ""}`);
      expect(PENDING.stuckBidsReach(1, "Denver", "180", "18:00")).toBe("Truck 1 is idle at Denver. Nothing within your dispatcher's 180 mi pays at Book now. As things stand, your dispatcher bids at 18:00.");
      expect(wallFarther(truck)).toBeNull();
      // A load past the reach that pays at Book now and may be booked by hand: named under the heading, the card's figures.
      const reach = wallReachMi(w, c, truck);
      const far = w.net.hubs
        .map((_, i) => i)
        .filter((h) => h !== truck.hub)
        .map((h) => ({ h, mi: placeLegMiles(w, truck.place, placeOfHub(h)) }))
        .filter((x) => x.mi > reach + 20 && x.mi < 290)
        .sort((a, b) => a.mi - b.mi)[0]!;
      expect(far).toBeDefined();
      const l = loadFrom(g, truck, far.h, {});
      // A new time, so the Next load cards are read again (limitsui.ts nextThree keeps them for the minute).
      w.t += 1;
      const first = nextThree(w, c, truck)[0]!;
      expect(first.row.l.id).toBe(l.id);
      expect(first.row.dh).toBeGreaterThan(reach);
      const line = wallFarther(truck);
      expect(line).toBe(PENDING.stuckFarther(placeWithState(w, l.originPlace), placeWithState(w, l.destPlace), fdFull(first.row.dh), profitSigned(first.row.profitBook)));
      expect(line).toMatch(/^Farther out you can book .+ → .+ yourself: [\d,]+ mi empty, profit \+[\d,]+\.$/);
      // The heading above it still names the reach: the two read together. Page batch P18, item 1: the round reads the truck's
      // reach as it will be then, wider after the hours to it, so it may bid on the load past the reach now.
      const a = wouldBidOf(w, c, truck);
      expect(wallLine(truck)).toBe(a && a.skip === null && a.bids.length > 0 ? PENDING.stuckBidsReach(n, place, mi, roundHH(w, a.roundT)) : PENDING.stuckPaysReach(n, place, mi, hh()));
      // One that doesn't pay at Book now: no Farther line (a new time, so the Next load cards are read again).
      l.bookNow = 0.3;
      l.ceiling = 0.4;
      w.t += 1;
      expect(wallFarther(truck)).toBeNull();
      // With the limits off: the old heading, no Farther line.
      withLimits(g, { enabled: false });
      expect(wallLine(truck)).not.toContain("within your dispatcher's");
      expect(wallFarther(truck)).toBeNull();
    });
    expect(PENDING.stuckFarther("Dallas, TX", "Tulsa, OK", "312", "+840")).toBe("Farther out you can book Dallas, TX → Tulsa, OK yourself: 312 mi empty, profit +840.");
  }, 300_000);

  it("the wall card draws the Farther line under its heading; Needs you keeps the heading alone", () => {
    const fleet = src("ui", "panels", "Fleet.tsx");
    expect(fleet).toContain("const farther = wallFarther(t);");
    expect(fleet).toContain('{farther ? <p class="small wallfarther">{farther}</p> : null}');
    // One place draws it: the wall card. Needs you and Today read wallLine alone.
    expect(count(src("logic.tsx"), "PENDING.stuckFarther(")).toBe(1);
    expect(count(fleet, "wallFarther(")).toBe(1);
  });
});

describe("3: the queued trip home names the job it follows", () => {
  it("the job in hand, the load booked ahead first, the miles home from its end; the two orders' words", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    const dal = w.net.hubs.findIndex((h) => h.id === "DAL");
    const l = loadFrom(g, truck, dal, {});
    truck.loadId = l.id;
    // Page batch P17, item 9: the lane with states.
    const lane = `${placeWithState(w, l.originPlace)} → ${placeWithState(w, l.destPlace)}`;
    const job = queuedJob(w, c, truck);
    expect(job.lane).toBe(lane);
    expect(job.end).toBe(w.net.places[l.destPlace]!.name);
    expect(job.mi).toBe(fdFull(placeLegMiles(w, l.destPlace, placeOfHub(c.homeHub))));
    // A load booked ahead goes first (trips.ts setIdle): the line names it.
    const ahead = loadFrom(g, truck, dal, {}, 1);
    truck.nextLoadId = ahead.id;
    expect(queuedJob(w, c, truck).lane).toBe(`${placeWithState(w, ahead.originPlace)} → ${placeWithState(w, ahead.destPlace)}`);
    delete truck.nextLoadId;
    // Ending at home: no run home, no miles.
    const home = { ...l, id: w.nextLoadId++, dest: c.homeHub, destPlace: placeOfHub(c.homeHub) } as Load;
    w.loads.set(home.id, home);
    truck.loadId = home.id;
    expect(queuedJob(w, c, truck).mi).toBeNull();
    truck.loadId = null;
    expect(queuedJob(w, c, truck)).toEqual({ lane: null, end: null, mi: null });
    // The words, each order.
    expect(PENDING.homeTimeQueuedJob("Dallas → Tulsa", "400", 2)).toBe("Heads home for days off after Dallas → Tulsa, on a load headed that way, or empty once it's within 400 mi of home or has waited 2 days for one. A load that's already booked goes first.");
    expect(PENDING.homeTimeQueuedJob(null, "400", 1)).toBe("Heads home for days off after this run, on a load headed that way, or empty once it's within 400 mi of home or has waited 1 day for one. A load that's already booked goes first.");
    expect(PENDING_RULES.homeAfterWorkQueuedJob("Dallas → Tulsa", "Tulsa", "1,420")).toBe("Runs home after Dallas → Tulsa, then keeps working: about 1,420 mi empty from Tulsa. Any load you've booked ahead goes first. With no days off, the days-away count doesn't reset.");
    expect(PENDING_RULES.homeAfterWorkQueuedJob(null, null, null)).toBe("Runs home after this run, then keeps working. Any load you've booked ahead goes first. With no days off, the days-away count doesn't reset.");
    // The old line and toast keep their words.
    expect(PENDING.homeTimeQueued("400", 2)).toMatch(/within 400 mi of home or has waited 2 days for one\.$/);
    const fleet = src("ui", "panels", "Fleet.tsx");
    expect(fleet).toContain("PENDING.homeTimeQueuedJob(queuedJob(w, c, t).lane,");
    expect(fleet).toContain("PENDING_RULES.homeAfterWorkQueuedJob(job.lane, job.end, job.mi)");
  }, 120_000);
});

describe("4: the night tick's name leads, and the shoulder line points to it", () => {
  it("the form's tick carries the guide row's name string", () => {
    const form = src("ui", "panels", "Dispatcher.tsx");
    expect(form).toContain('<span class="nightstopname">{PENDING.nightStopSwitchName}</span>');
    expect(form).toContain('name={PENDING.nightStopSwitchName} describedBy="nightstop-switch-label"');
    const cfg = { ...GAME_RUN, businesses: { ...GAME_RUN.businesses, enabled: true, parking: { ...GAME_RUN.businesses.parking, stopInTown: true } } };
    const html = operationsPages(cfg).find((p) => p.id === "orders")!.html;
    expect(html).toContain(`<td>${PENDING.nightStopSwitchName}</td>`);
    // Page batch P15, item 8(b): the card, its tab and the switch's place under the fold.
    expect(PENDING.shoulderPointer(PENDING.nightStopSwitchName)).toBe(`To stop in a town when one is in reach, turn on ${PENDING.nightStopSwitchName} on Your dispatcher's card, on the Truck tab, just under More rules.`);
  });

  it("the pointer: shown with the tick off where a tick changes tonight, not with it on, not where it isn't offered", async () => {
    const { g, c, truck } = await game();
    const w = g.w;
    const base = w.cfg;
    const offer = (on: boolean) => {
      w.cfg = { ...base, businesses: { ...base.businesses, enabled: true, parking: { ...base.businesses.parking, stopInTown: on, stopInTownMidLeg: false } } };
    };
    expect(g.act({ type: "reposition_truck", truckId: truck.id, hubId: "DAL" }).ok).toBe(true);
    offer(true);
    delete c.nightStop;
    const ticked = nightStop(w, truck, { ...c, nightStop: "town" });
    expect(shoulderPointerShown(w, truck, c)).toBe(ticked !== null && ticked.kind !== "shoulder");
    // Ticked: no pointer.
    c.nightStop = "town";
    expect(shoulderPointerShown(w, truck, c)).toBe(false);
    // Not offered: no pointer.
    delete c.nightStop;
    offer(false);
    expect(shoulderPointerShown(w, truck, c)).toBe(false);
    expect(src("ui", "panels", "Rolling.tsx")).toContain("shoulderPointerShown(w, t, c) ? ` ${PENDING.shoulderPointer(PENDING.nightStopSwitchName, DISPATCHER.title, DISPATCHER.moreRules)}` : \"\"");
  }, 120_000);
});

describe("5: the market note and the load sheet's market line", () => {
  it("the note's class is not the pill's; the sheet's line gives the hub card's word and number", async () => {
    const board = src("ui", "panels", "Board.tsx");
    expect(board).toContain('<span class="small muted marketnote">{BOARD.hotTo(name(l.dest))}</span>');
    expect(board).toContain('<span class="small muted marketnote">{BOARD.tightTo(name(l.dest))}</span>');
    expect(board).not.toContain('<span class="chip good">{BOARD.hotTo(');
    expect(board).toContain("marketLine(w, l)");
    expect(src("ui", "panels", "Loads.tsx")).toContain("marketLine(w, l)");
    const { g } = await game();
    const w = g.w;
    const hub = w.net.hubs.findIndex((h) => h.id === "DAL");
    const van = EQUIPMENT.indexOf("van");
    for (const ratio of [1.6, 1.2, 0.9, 0.6]) {
      w.lastRatioEq[planIndex(hub, van)] = ratio;
      const word = marketWord(ratio);
      const card = hubFacts(w, hub).freight[1]!;
      expect(card).toBe(`${ratio.toFixed(1)} loads per truck · ${word}`);
      expect(marketLine(w, { dest: hub, equipment: "van" })).toEqual([`Market at ${w.net.hubs[hub]!.name}`, `${word} · ${ratio.toFixed(1)} loads per truck`]);
    }
    expect(PENDING.marketValue("tight", "1.2")).toBe("tight · 1.2 loads per truck");
  }, 120_000);
});

describe("6: the pay card on a phone", () => {
  it("each listed control carries what the 40 px rule targets; the figure sheet's margin; the home price wraps; the card lands in view", () => {
    const page = src("page.html");
    const phone = page.slice(page.indexOf("@media (max-width: 899px)"));
    for (const rule of [
      ".kv dd .fig, .agree li .fig { min-height: 40px; min-width: 40px; }",
      ".costchip { display: inline-flex; align-items: center; min-height: 40px; min-width: 40px; }",
      ".alertdot { height: 40px; min-width: 40px; border-radius: 20px; }",
      ".returncard .linkish { min-height: 40px; min-width: 40px; }",
      ".coswitch { min-height: 40px; min-width: 40px; }",
      ".movebtn .price { white-space: normal; overflow-wrap: anywhere; }",
    ])
      expect(phone).toContain(rule);
    expect(page).toContain(".explainbody { padding-right: 6px; }");
    expect(page).toContain(".delivered { scroll-margin-top: 8px; }");
    const rolling = src("ui", "panels", "Rolling.tsx");
    // The pay card, the profit card, and (wave 8) the summary that stands for a pile of them.
    expect(count(rolling, "<LandInView k=")).toBe(3);
    expect(rolling).toContain('document.querySelector<HTMLElement>(".delivered")');
    expect(rolling).toContain("if (!isPhone() ||");
  });
});

describe("7: Julia shows a step while its subject is in front of the player", () => {
  it("the dispatcher's step waits while no truck stands idle and while a pay card is open, and comes back after", async () => {
    const { g, c, truck } = await game();
    const w = g.w;
    c.firstHandBidDay = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
    const waits = (card: boolean) => (s: { id: string }) => s.id === "orders" && ordersWait(w, c, card);
    // Before: the truck idle, no card: the step is current.
    expect(truck.status).toBe("idle");
    expect(walkProgress(GAME_RUN, w, c, [], undefined, waits(false)).step?.id).toBe("orders");
    // Its moment passes: the truck on the road (the drive is "The truck rolls"'s), or the pay card open ("Getting paid"'s).
    expect(g.act({ type: "reposition_truck", truckId: truck.id, hubId: "PHX" }).ok).toBe(true);
    expect(ordersWait(w, c, false)).toBe(true);
    expect(walkProgress(GAME_RUN, w, c, [], undefined, waits(false)).step?.id).not.toBe("orders");
    truck.status = "idle";
    expect(ordersWait(w, c, true)).toBe(true);
    expect(walkProgress(GAME_RUN, w, c, [], undefined, waits(true)).step?.id).not.toBe("orders");
    // After: idle again, the card closed: back, not done.
    expect(ordersWait(w, c, false)).toBe(false);
    expect(walkProgress(GAME_RUN, w, c, [], undefined, waits(false)).step?.id).toBe("orders");
  }, 120_000);

  it("\"The truck rolls\" needs a truck on a job, not a delivery alone; \"Getting paid\" waits for the card", async () => {
    const { g, c, truck } = await game();
    const w = g.w;
    expect(haulSubject(w, c)).toBe(false);
    c.delivered = 1;
    expect(haulSubject(w, c)).toBe(false);
    truck.loadId = 999_999;
    expect(haulSubject(w, c)).toBe(true);
    truck.loadId = null;
    const ui = src("ui", "Walkthrough.tsx");
    expect(ui).toContain('if (step.id === "haul") return haulSubject(g.w, c) ? "fleet" : null;');
    // Wave 8: with no subject in front, her next step shows (stepNext) before the bare What now?.
    expect(ui).toContain('if (!queued && step!.id === "haul" && !haulSubject(g.w, c)) return her() ?? stepNext(step!.id) ?? bare(step!.mood);');
    expect(ui).toContain('if (!queued && step!.id === "paid" && !seen("say:paid") && S.delivered === null) return her() ?? stepNext(step!.id) ?? bare(step!.mood);');
    expect(ui).toContain("!skips.includes(x.id) && subjectHere(x)");
    expect(ui).toContain("if (step.id === \"haul\") return haulSubject(g.w, c);");
    expect(walkSteps(GAME_RUN).map((s) => s.id).slice(0, 4)).toEqual(["welcome", "board", "orders", "haul"]);
  }, 120_000);

  it("the closing line names the board's own mark", () => {
    const mark = BOARD.stripCloses("14:00", true);
    expect(mark).toBe("closes 14:00 · rate rising");
    expect(WINDOWS.iuliiaFirstClosing(mark)).toBe('A load marked "closes 14:00 · rate rising" has a pickup closing soon, so its rate climbs each round until then. Wait too long and nobody hauls it.');
    expect(WINDOWS.iuliiaFirstClosing(mark)).not.toMatch(/this one/i);
    expect(src("ui", "panels", "Board.tsx")).toContain('iuliiaOnce("win:closing", WINDOWS.iuliiaFirstClosing(mark))');
  });
});

/** The board-said line's figures, signed as they move the card's Profit from the board's (page batch P11's clause). */
function lineFigures(line: string): number[] {
  const n = (x: string) => Number(x.replace(/,/g, ""));
  const out: number[] = [];
  const said = /board said ([+−])([\d,]+)/.exec(line)!;
  out.push((said[1] === "−" ? -1 : 1) * n(said[2]!));
  const aside = /after setting aside (.*?)\. This card/.exec(line);
  if (aside) for (const m of aside[1]!.matchAll(/([\d,]+) (?:for|toward)/g)) out.push(n(m[1]!));
  const rent = /That's why profit is ([\d,]+) (above|below) the board's figure\.|That puts profit ([\d,]+) above the board's figure\.|That puts profit ([\d,]+) below the board's figure\./.exec(line);
  if (rent) out.push(rent[1] ? (rent[2] === "below" ? -1 : 1) * n(rent[1]) : rent[3] ? n(rent[3]) : -n(rent[4]!));
  const detention = /Detention added ([\d,]+), which the board doesn't count\./.exec(line);
  if (detention) out.push(n(detention[1]!));
  const paid = /The load paid ([\d,]+) (less|more) than it was booked at\./.exec(line);
  if (paid) out.push((paid[2] === "less" ? -1 : 1) * n(paid[1]!));
  const trip = /The trip cost ([\d,]+) (more|less) than the board's estimate\./.exec(line);
  if (trip) out.push((trip[2] === "more" ? -1 : 1) * n(trip[1]!));
  return out;
}
const sum = (xs: number[]): number => xs.reduce((s, x) => s + x, 0);

describe("8: the lease clause in two short sentences, each case with its sum", () => {
  const none = { runFd: 0, repairsFd: 0, insuranceFd: 0 };
  const said = (rent: BoardSaid["rent"], asides = none): BoardSaid => ({ fd: 837, dispatcher: true, asides, rent, bookedFd: 3_669 });
  const cases: { name: string; s: BoardSaid; profit: number; want: string }[] = [
    {
      name: "new week, none counted, nothing else moves profit",
      s: said({ counted: 0, found: 318, newWeek: true }),
      profit: 1_155,
      want: " A new lease week started before the load delivered, so 318 of the lessor's share went toward the new week's minimum, which you owe anyway. That's why profit is 318 above the board's figure.",
    },
    {
      name: "new week, some counted, more",
      s: said({ counted: 100, found: 318, newWeek: true }),
      profit: 1_055,
      want: " A new lease week started before the load delivered, so 218 more of the lessor's share than the board counted went toward the new week's minimum, which you owe anyway. That's why profit is 218 above the board's figure.",
    },
    {
      name: "new week, less",
      s: said({ counted: 400, found: 82, newWeek: true }),
      profit: 519,
      want: " A new lease week started before the load delivered, so 318 less of the lessor's share than the board counted went toward the new week's minimum. That's why profit is 318 below the board's figure.",
    },
    {
      name: "this week, more, with a set-aside",
      s: said({ counted: 0, found: 318, newWeek: false }, { runFd: 181.2, repairsFd: 0, insuranceFd: 0 }),
      profit: 1_320,
      want: " 318 more of the lessor's share than the board counted went toward this week's lease minimum, which you owe anyway. That puts profit 318 above the board's figure.",
    },
    {
      name: "this week, less, with a set-aside",
      s: said({ counted: 400, found: 82, newWeek: false }, { runFd: 181.2, repairsFd: 0, insuranceFd: 0 }),
      profit: 700,
      want: " 318 less of the lessor's share than the board counted went toward this week's lease minimum. That puts profit 318 below the board's figure.",
    },
  ];
  for (const k of cases)
    it(k.name, () => {
      const line = boardSaidLine(k.s, { profit: k.profit, detention: 0, load: 3_669 });
      expect(line).toContain(k.want);
      expect(sum(lineFigures(line))).toBe(k.profit);
      expect(line).not.toContain("This card doesn't count");
      expect(line).not.toContain("—");
    });

  it("a trip that cost more beside it: the clause says its part, and the line still adds up", () => {
    const line = boardSaidLine(said({ counted: 0, found: 318, newWeek: true }), { profit: 1_139, detention: 0, load: 3_669 });
    expect(line).toContain("That puts profit 318 above the board's figure.");
    expect(line).toContain("The trip cost 16 more than the board's estimate.");
    expect(sum(lineFigures(line))).toBe(1_139);
  });
});

describe("9: small things", () => {
  it("Release's muted rule line, the ETA's weekday form, one period style in the guide's table", () => {
    expect(PENDING.releaseRule("10%", "25%", "Tue 14:00")).toBe("Releasing this load costs 10% of its pay as booked until Tue 14:00, then 25% in the last rounds before its pickup closes.");
    expect(PENDING.releaseRule("10%", "25%", null)).toBe("Releasing it now costs 25% of its pay as booked: it's in the last rounds before its pickup closes.");
    const fleet = src("ui", "panels", "Fleet.tsx");
    expect(count(fleet, "{releaseRuleLine(w, ")).toBe(2);
    expect(fleet).toContain('class="muted small releaserule"');
    const rolling = src("ui", "panels", "Rolling.tsx");
    expect(rolling).toContain("{ROLLING.eta(whenAt(w, eta))}");
    expect(rolling).not.toContain("shortDate(");
    const html = operationsPages(GAME_CONFIG).find((p) => p.id === "orders")!.html;
    const second = [...html.matchAll(/<tr><td>.*?<\/td><td>(.*?)<\/td><\/tr>/g)].map((m) => m[1]!);
    expect(second.length).toBeGreaterThan(5);
    for (const x of second) expect(x, x).toMatch(/[.!?]$/);
  });
});

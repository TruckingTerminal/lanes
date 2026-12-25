import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB, syntheticCassCycle } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  applyAction,
  clockStopsAtTakeOn,
  crash,
  createWorld,
  dayOf,
  desperationParts,
  dispatchPlan,
  formCompany,
  hubOpen,
  noShow,
  setRuleTap,
  sitSince,
  stealCargo,
  stepHour,
  type Company,
  type Load,
  type RuleTouch,
  type Truck,
  type World,
} from "../src/index.js";

/**
 * dispatcher.limits.noLoadClockStopsAtTake: the idle clock ("no load for") stops whenever the truck takes a load as its
 * job (trips.ts startJob), whichever way the load came, and is not carried over an empty move or a repair while a load is
 * booked ahead for the truck (dispatcherLimits.ts carryNoLoadClock, board.ts moveEmpty). Off, a load booked ahead and
 * taken as a move, a repair, a release or a no-show ends keeps the clock the move or the stop set. And a truck that loses
 * its load after the take (cargo stolen, risk.ts stealCargo; the load stolen by its carrier, fraud.ts stealLoad; a crash,
 * safety.ts crash) starts the clock at that moment (dispatcherLimits.ts noLoadClockAtLoss), as at a no-show.
 */
const LIVE = gameRunWorld();
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const HOU = hubIdx("HOU");
const HOUR = 60;
const SAT = 30; // hours the truck sat before each scene

const cfgWith = (on: boolean, more: Record<string, unknown> = {}): EconomyConfig =>
  applyLevers(LIVE, { "dispatcher.limits.noLoadClockStopsAtTake": on, "breakdowns.per1000MiNew": 0, ...more });

/** A person's free-path carrier at Dallas (or a stand-in, or with `ai` a company of the game's), no orders, its truck idle for SAT hours. */
function scene(on: boolean, standIn = false, more: Record<string, unknown> = {}, ai = false): { w: World; c: Company; truck: Truck } {
  const w = createWorld({ cfg: cfgWith(on, more), net, feeds: neutralFeeds, seed: 5 });
  w.loads.clear();
  const c = formCompany(w, { name: "Carrier", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: true, human: !standIn && !ai });
  if (standIn) c.standIn = true;
  c.orders = [];
  c.firstHandBidDay = 0;
  const truck = w.trucksByCompany.get(c.id)![0]!;
  truck.idleSinceT = w.t - SAT * HOUR;
  return { w, c, truck };
}

/** A van load on the board from `origin` to the nearest hub 150 to 600 miles away. */
function load(w: World, origin: number): Load {
  const lane = net.lanes.filter((l) => l.origin === origin && l.miles > 150 && l.miles < 600).sort((a, b) => a.miles - b.miles)[0]!;
  const l: Load = {
    id: w.nextLoadId++, laneId: lane.id, origin, dest: lane.dest, miles: lane.miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: 30, bookNow: 29,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: PLACE_OF_HUB[origin]!, destPlace: PLACE_OF_HUB[lane.dest]!, appointmentT: 1e12, slotT: 0, routeHours: lane.miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
  };
  w.loads.set(l.id, l);
  return l;
}

/** Steps the world until `done`, taking the round's new freight off the board (the scene's own loads stay). */
function stepUntil(w: World, done: () => boolean, hours = 120): void {
  const own = new Set([...w.loads.keys()]);
  for (let h = 0; h < hours && !done(); h++) {
    stepHour(w);
    for (const l of [...w.loads.values()]) if (!own.has(l.id) && l.status === "open") w.loads.delete(l.id);
  }
  expect(done()).toBe(true);
}

const book = (w: World, c: Company, truck: Truck, l: Load) => expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: l.id })).toEqual({ ok: true });

/** The hours the dispatcher's plan for the truck's next load reads as the truck's hours without a load (windows.ts dispatchPlan). */
function plannedIdleHours(w: World, c: Company, truck: Truck): number | null {
  const plan = dispatchPlan(w, truck);
  if (!plan || !plan.ahead) return null;
  return desperationParts(w, c, plan.at).idle.hours;
}

describe("dispatcher.limits.noLoadClockStopsAtTake", () => {
  it("is off in the base config, on in the live levers and off in a world of the game's companies; it can be set by its config path", () => {
    expect(economyConfig.dispatcher.limits.noLoadClockStopsAtTake ?? false).toBe(false);
    expect(withLiveLevers().dispatcher.limits.noLoadClockStopsAtTake).toBe(true);
    expect(LIVE.dispatcher.limits.noLoadClockStopsAtTake).toBe(false);
    expect(cfgWith(true).dispatcher.limits.noLoadClockStopsAtTake).toBe(true);
    expect(LIVE.windows?.enabled).toBe(true);
    expect(LIVE.windows?.releaseCurrent).toBe(true);
  });

  it("a load booked ahead during an empty move, taken on arrival: on, the clock stops as the truck takes it; off, it keeps the move's clock", () => {
    for (const on of [false, true]) {
      const { w, c, truck } = scene(on);
      expect(clockStopsAtTakeOn(w)).toBe(on);
      const since = truck.idleSinceT;
      expect(applyAction(w, c.id, { type: "reposition_truck", truckId: truck.id, hubId: "HOU" })).toEqual({ ok: true });
      expect(truck.sitSinceT).toBe(since);
      const l = load(w, HOU);
      book(w, c, truck, l);
      expect(truck.nextLoadId).toBe(l.id);
      expect(truck.sitSinceT).toBeUndefined(); // the booking stops it (board.ts assign), either way
      stepUntil(w, () => truck.loadId === l.id);
      expect(truck.sitSinceT).toBe(on ? undefined : since);
      // The dispatcher's plan for the next load, once the truck is near free, reads its hours from when it will be free.
      stepUntil(w, () => plannedIdleHours(w, c, truck) !== null || truck.loadId !== l.id, 200);
      const planned = plannedIdleHours(w, c, truck);
      expect(planned).not.toBeNull();
      if (on) expect(planned).toBe(0);
      else expect(planned!).toBeGreaterThan(SAT);
    }
  });

  it("a load booked ahead during a repair, taken as the repair ends: on, the clock stops; off, the shop carries the clock from before the booking", () => {
    for (const on of [false, true]) {
      const { w, c, truck } = scene(on);
      const since = truck.idleSinceT;
      truck.status = "repair";
      truck.repairUntilT = w.t + 2 * HOUR;
      const l = load(w, DAL);
      book(w, c, truck, l);
      expect(truck.nextLoadId).toBe(l.id);
      stepUntil(w, () => truck.loadId === l.id);
      expect(truck.sitSinceT).toBe(on ? undefined : since);
      expect(sitSince(truck)).toBe(on ? truck.idleSinceT : since);
    }
  });

  it("a repair that ends with the booked load gone: on, the clock starts at the repair's end; off, it runs from before the booking", () => {
    for (const on of [false, true]) {
      const { w, c, truck } = scene(on);
      const since = truck.idleSinceT;
      truck.status = "repair";
      truck.repairUntilT = w.t + 2 * HOUR;
      const l = load(w, DAL);
      book(w, c, truck, l);
      w.loads.get(l.id)!.status = "open"; // the booking left the truck's hands before the repair ended
      stepUntil(w, () => truck.status === "idle");
      expect(truck.loadId).toBeNull();
      expect(sitSince(truck)).toBe(on ? truck.idleSinceT : since);
    }
  });

  it("the load in hand released with another booked ahead: on, the clock stops as the truck takes the next; off, it runs from the release", () => {
    for (const on of [false, true]) {
      const { w, c, truck } = scene(on);
      const l1 = load(w, HOU);
      book(w, c, truck, l1);
      expect(truck.status).toBe("toPickup");
      const l2 = load(w, l1.dest);
      book(w, c, truck, l2);
      expect(truck.nextLoadId).toBe(l2.id);
      stepHour(w);
      const releasedAt = w.t;
      expect(applyAction(w, c.id, { type: "release_load", loadId: l1.id })).toMatchObject({ ok: true });
      stepUntil(w, () => truck.loadId === l2.id);
      expect(truck.sitSinceT).toBe(on ? undefined : releasedAt);
    }
  });

  it("the load in hand a no-show with another booked ahead: on, the clock stops as the truck takes the next; off, it runs from the no-show", () => {
    for (const on of [false, true]) {
      const { w, c, truck } = scene(on);
      const l1 = load(w, HOU);
      book(w, c, truck, l1);
      expect(truck.status).toBe("toPickup");
      const l2 = load(w, l1.dest);
      book(w, c, truck, l2);
      expect(truck.nextLoadId).toBe(l2.id);
      stepHour(w);
      const at = w.t;
      noShow(w, l1);
      expect(truck.loadId).toBeNull();
      expect(truck.sitSinceT).toBe(at);
      stepUntil(w, () => truck.loadId === l2.id);
      expect(truck.sitSinceT).toBe(on ? undefined : at);
    }
  });

  it("a load booked past a hired driver's days off, taken as they end (trips.ts departHeld): on, the clock stops at the take; off, a clock held while it waited is kept", () => {
    for (const on of [false, true]) {
      const { w, c, truck } = scene(on);
      const d = w.staff[truck.driverId - 1]!;
      d.owner = false; // labor.homeTimeHolds holds a hired driver's days off
      d.homeUntilDay = dayOf(w.t, w.cfg) + 2;
      const l = load(w, DAL);
      l.readyT = d.homeUntilDay * w.cfg.time.gameMinutesPerDay + 6 * HOUR; // ready after the days off
      l.latestPickupT = l.readyT + 24 * HOUR;
      l.latestDeliveryT = l.latestPickupT + 4 * 24 * HOUR;
      book(w, c, truck, l);
      expect([truck.status, truck.nextLoadId]).toEqual(["idle", l.id]);
      expect(truck.sitSinceT).toBeUndefined(); // the booking stops it (board.ts assign), either way
      const held = truck.idleSinceT;
      truck.sitSinceT = held; // a clock held while the load waits (as a repair's end carries it with the switch off)
      stepUntil(w, () => truck.loadId === l.id, 24 * 4);
      expect(dayOf(w.t, w.cfg)).toBeGreaterThanOrEqual(d.homeUntilDay ?? 0);
      expect(truck.sitSinceT).toBe(on ? undefined : held);
    }
  });

  it("a booking that starts at once stops the clock either way, and a delivery starts it again", () => {
    for (const on of [false, true]) {
      const { w, c, truck } = scene(on);
      truck.sitSinceT = truck.idleSinceT - 10 * HOUR;
      const l = load(w, DAL);
      book(w, c, truck, l);
      expect(truck.loadId).toBe(l.id);
      expect(truck.sitSinceT).toBeUndefined();
      stepUntil(w, () => truck.loadId === null && truck.status === "idle", 200);
      expect(sitSince(truck)).toBe(truck.idleSinceT);
    }
  });

  /** The scene's truck with a Dallas load taken at once, stepped until it is `status` (its clock stopped by the take). */
  function hauling(on: boolean, status: "toPickup" | "loaded", more: Record<string, unknown> = {}, standIn = false, ai = false) {
    const sc = scene(on, standIn, more, ai);
    const l = load(sc.w, status === "toPickup" ? HOU : DAL);
    book(sc.w, sc.c, sc.truck, l);
    expect(sc.truck.loadId).toBe(l.id);
    if (status === "loaded") stepUntil(sc.w, () => sc.truck.status === "loaded");
    expect(sc.truck.status).toBe(status);
    expect(sc.truck.sitSinceT).toBeUndefined();
    return { ...sc, l };
  }

  it("cargo stolen from the truck (risk.ts stealCargo): on, the clock starts at the theft; off, it stays stopped", () => {
    for (const on of [false, true]) {
      const { w, c, truck, l } = hauling(on, "loaded");
      stepHour(w);
      const at = w.t;
      stealCargo(w, truck, c, l);
      expect(truck.loadId).toBeNull();
      expect(truck.sitSinceT).toBe(on ? at : undefined);
    }
  });

  it("the load stolen by its own carrier (fraud.ts stealLoad): on, the clock starts at the theft; off, it stays stopped", () => {
    for (const on of [false, true]) {
      const { w, c, truck } = hauling(on, "loaded", { "fraud.theft.byCarrier": true });
      stepHour(w);
      const at = w.t;
      expect(applyAction(w, c.id, { type: "steal_load", truckId: truck.id })).toMatchObject({ ok: true });
      expect(truck.loadId).toBeNull();
      expect(truck.sitSinceT).toBe(on ? at : undefined);
    }
  });

  it("a crash with the load aboard or on the way to its pickup (safety.ts crash): on, the clock starts at the crash; off, it stays stopped", () => {
    for (const on of [false, true]) {
      for (const status of ["loaded", "toPickup"] as const) {
        const { w, c, truck, l } = hauling(on, status);
        const at = w.t;
        crash(w, truck, c);
        expect(truck.loadId).toBeNull();
        expect(w.loads.get(l.id)?.status ?? "gone").not.toBe("assigned");
        expect(truck.sitSinceT).toBe(on ? at : undefined);
      }
    }
  });

  it("a load lost on a truck whose company the clock does not run for (the game's own company, a stand-in off the no-load clock): the clock stays stopped, on or off", () => {
    for (const on of [false, true]) {
      for (const who of ["ai", "standIn"] as const) {
        for (const loss of ["theft", "crash"] as const) {
          const { w, c, truck, l } = hauling(on, "loaded", {}, who === "standIn", who === "ai");
          expect(c.human).toBe(false);
          stepHour(w);
          if (loss === "theft") stealCargo(w, truck, c, l);
          else crash(w, truck, c);
          expect(truck.loadId).toBeNull();
          expect(truck.sitSinceT).toBeUndefined();
        }
      }
    }
  });

  it("a crash with no load: the clock is left as it was, on or off", () => {
    for (const on of [false, true]) {
      const { w, c, truck } = scene(on);
      truck.sitSinceT = truck.idleSinceT;
      const before = truck.sitSinceT;
      stepHour(w);
      crash(w, truck, c);
      expect(truck.sitSinceT).toBe(before);
    }
  });

  it("a stand-in's clock (standInNoLoadClock): the world's tap is told the clock kept over an empty move, not over a repair", () => {
    for (const on of [false, true]) {
      const { w, c, truck } = scene(on, true, { "population.humansOnly.standInNoLoadClock": true });
      const told: RuleTouch[] = [];
      setRuleTap(w, (r) => told.push(r));
      const since = truck.idleSinceT;
      truck.status = "repair";
      truck.repairUntilT = w.t + 2 * HOUR;
      stepUntil(w, () => truck.status === "idle");
      expect(truck.sitSinceT).toBe(since); // the clock runs on over the shop
      expect(told.filter((r) => r.rule === "standInClock")).toEqual([]);
      expect(applyAction(w, c.id, { type: "reposition_truck", truckId: truck.id, hubId: "HOU" })).toEqual({ ok: true });
      expect(told.filter((r) => r.rule === "standInClock")).toEqual([]); // the clock was already carried over the shop
    }
  });
});

describe("dispatcher.limits.noLoadClockStopsAtTake in a test world of stand-ins on the no-load clock", () => {
  /** The live levers' world of people's companies with its stand-ins on the no-load clock (as stand-ins.test.ts opens one). */
  const ON = (stops: boolean) =>
    applyLevers(withLiveLevers(), {
      "population.humansOnly.enabled": true,
      "population.humansOnly.standIns": 20,
      "population.humansOnly.standInsPerMonth": 5,
      "population.humansOnly.standInsCap": 400,
      "population.humansOnly.standInNoLoadClock": true,
      "population.dial.enabled": false,
      "freight.workingTrucks.enabled": true,
      "freight.followTrucks.enabled": true,
      "freight.openMap.enabled": true,
      "dispatcher.limits.noLoadClockStopsAtTake": stops,
    });

  /** Truck-hours over `days` on which a truck with a load in hand still has the idle clock held (Truck.sitSinceT). */
  function loadedHoursHeld(stops: boolean, days: number, seed = 41): { held: number; loaded: number } {
    const cfg = ON(stops);
    const w = createWorld({ cfg, net: buildNetwork(hubs, cfg), feeds: { ...neutralFeeds, cycle: syntheticCassCycle({ seed }) }, seed });
    const homes = w.net.starterIdx.filter((i) => hubOpen(w, i)).map((i) => w.net.hubs[i]!.id);
    populate(w, { freeOwnerOperators: 20, fleets: 0, brokers: 0, homes, standIns: true });
    let held = 0;
    let loaded = 0;
    while (dayOf(w.t, w.cfg) < days) {
      stepHour(w, ruleBotHook);
      for (const t of w.trucks) {
        if (t.companyId === 0 || t.loadId === null) continue;
        loaded++;
        if (t.sitSinceT !== undefined) held++;
      }
    }
    return { held, loaded };
  }

  it("on, no truck holding a load has the clock held, at any hour; off, some do", () => {
    const off = loadedHoursHeld(false, 30);
    const on = loadedHoursHeld(true, 30);
    expect(off.loaded).toBeGreaterThan(1000);
    expect(off.held).toBeGreaterThan(0);
    expect(on.loaded).toBeGreaterThan(1000);
    expect(on.held).toBe(0);
  }, 120_000);
});

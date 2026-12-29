import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB, syntheticCassCycle } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  applyAction,
  bookLoad,
  companyAccount,
  createWorld,
  crewed,
  cycleLimitMin,
  emptyRunStops,
  formCompany,
  hubOpen,
  legalDrivingMin,
  loadStops,
  resting,
  stepHour,
  type Company,
  type Load,
  type Truck,
  type World,
} from "../src/index.js";
import { placeLegMiles, seatDriver } from "../src/world.js";
import { liveWith, MAP_OPENS, WAYS } from "./freight-ways.js";
import { liveBefore20261225 } from "./live-before-2026-12-25.js";

/**
 * dispatcher.limits.legCash.offDutyClock: the leg reader's run of a truck's hours (trips.ts loadStops, emptyRunStops;
 * windows.ts Run.start's `ledger`) gives the day's hours back once hos.restHours have passed since the truck last drove,
 * across every stop and wait together, as trips.ts dutyResetAt does; holds a night already charged in the truck's shift for
 * the whole shift, as sites.ts parkForTheNight charges one night a shift; stands out a week spent on the way until the
 * truck is next asked past hos.restartHours, setting out in a shift whose night is already charged where a duty day opened
 * while it stood; and takes the company's dock priority (standing.ts) off the dwells. Each against the ledger's nights
 * (rest: idle fuel); off, the reader reads them as before.
 */
const LIVE = liveWith(MAP_OPENS);
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const HOUR = 60;

/** No early stop at a site, no dock hours or slots, no breakdowns, the dwells at one length: every night a clock's. */
const plainOf = (cfg: EconomyConfig): EconomyConfig =>
  applyLevers({ ...cfg, seasonClose: { ...cfg.seasonClose, enabled: false } }, {
    "businesses.enabled": false,
    "docks.enabled": false,
    "breakdowns.per1000MiNew": 0,
    "dwell.loadMinutes": [90, 90],
    "dwell.unloadMinutes": [90, 90],
  });
const PLAIN = plainOf(LIVE);
const cfgWith = (on: boolean, base: EconomyConfig = PLAIN) => applyLevers(base, { "dispatcher.limits.legCash.offDutyClock": on });

function scene(on: boolean, human: boolean, home: string) {
  const w = createWorld({ cfg: cfgWith(on), net, feeds: neutralFeeds, seed: 13, keepLedgerEntries: true });
  w.loads.clear();
  w.t = 3 * w.cfg.time.gameMinutesPerDay + 8 * HOUR;
  const c: Company = formCompany(w, { name: "Carrier", role: "carrier", homeHubId: home, strategy: "test", orders: [], freePath: false, human });
  c.firstHandBidDay = 0;
  c.minBrokerCredit = 0;
  c.authority.since -= 400;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 300_000, "test");
  const truck = addTruck(w, c, "owned", "workhorse", "van");
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  const h = hubIdx(home);
  truck.place = truck.targetPlace = PLACE_OF_HUB[h]!;
  truck.hub = truck.targetHub = h;
  return { w, c, truck };
}

/** A van load from where the truck stands to `dest`, open, ready at `readyT` (now when absent). */
function load(w: World, truck: Truck, dest: string, readyT?: number): Load {
  const d = hubIdx(dest);
  const lane = net.lanes.find((l) => l.origin === truck.hub && l.dest === d)!;
  const miles = Math.round(placeLegMiles(w, truck.place, PLACE_OF_HUB[d]!));
  const l: Load = {
    id: w.nextLoadId++, laneId: lane.id, origin: truck.hub, dest: d, miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 3, spotShipperRate: 3, refRate: 2.5, ceiling: 3, bookNow: 2.5,
    postedRound: w.round + 1, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: truck.place, destPlace: PLACE_OF_HUB[d]!, appointmentT: 1e12, slotT: 0, routeHours: lane.hours ?? miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...(readyT !== undefined ? { readyT } : {}),
  };
  w.loads.set(l.id, l);
  return l;
}

/** Books the load for the truck now and steps until it is delivered: the nights the ledger charged (rest: idle fuel). */
function ledgerNights(w: World, c: Company, truck: Truck, l: Load): number {
  const from = w.ledger.entries.length;
  expect(bookLoad(w, c, truck, l, 0, true)).toBeNull();
  for (let h = 0; h < 24 * 8 && l.status !== "delivered"; h++) stepHour(w);
  expect(l.status).toBe("delivered");
  return w.ledger.entries.slice(from).filter((e) => e.ref === `rest:${truck.id}` && e.to === "sink:idle_fuel").length;
}

describe("dispatcher.limits.legCash.offDutyClock: the setting", () => {
  it("is off in the base config and on in the live levers; it can be set by its config path", () => {
    expect(economyConfig.dispatcher.limits.legCash?.offDutyClock ?? false).toBe(false);
    expect(LIVE.dispatcher.limits.legCash?.offDutyClock).toBe(true);
    expect(cfgWith(false).dispatcher.limits.legCash?.offDutyClock).toBe(false);
    expect(cfgWith(true).dispatcher.limits.legCash?.offDutyClock).toBe(true);
    expect(LIVE.hos.restHours).toBeGreaterThan(0);
  });
});

describe("dispatcher.limits.legCash.offDutyClock: the reader's nights against the ledger", () => {
  it("a wait for the ready time and the loading, together a rest since the truck last drove: the day's hours come back, no night", () => {
    for (const human of [false, true]) {
      const got: number[] = [];
      for (const on of [false, true]) {
        const { w, c, truck } = scene(on, human, "DAL");
        // Driven nearly all its day, stopped an hour ago; the load ready in 9.5 hours, 90 minutes to load: 12 hours off duty.
        truck.shiftStartT = w.t - 12 * HOUR;
        truck.shiftDrivenMin = legalDrivingMin(w, truck) - 30;
        truck.offDutySinceT = w.t - HOUR;
        truck.breakShiftT = truck.shiftStartT;
        truck.cycleMin = 0;
        truck.cycleLastT = w.t - HOUR;
        const l = load(w, truck, "HOU", w.t + 9.5 * HOUR);
        const read = loadStops(w, truck, l, 0).nights;
        const ledger = ledgerNights(w, c, truck, l);
        expect(ledger).toBe(0);
        got.push(read);
        if (on) expect(read).toBe(ledger);
      }
      // A person's company reads its known reset (windows.restUntilReset) where the truck has not driven since; an AI company's did not.
      if (!human) expect(got[0]).toBe(1);
    }
  });

  it("a night already charged in the truck's shift: none charged when its hours run out later in the same shift", () => {
    const got: number[] = [];
    for (const on of [false, true]) {
      const { w, c, truck } = scene(on, true, "DAL");
      truck.shiftStartT = w.t - 5 * HOUR;
      truck.restShiftT = truck.shiftStartT;
      truck.shiftDrivenMin = legalDrivingMin(w, truck) - 120;
      truck.offDutySinceT = w.t;
      truck.breakShiftT = truck.shiftStartT;
      truck.cycleMin = 0;
      truck.cycleLastT = w.t;
      const l = load(w, truck, "HOU");
      const read = loadStops(w, truck, l, 0).nights;
      const ledger = ledgerNights(w, c, truck, l);
      expect(ledger).toBe(0);
      got.push(read);
      if (on) expect(read).toBe(ledger);
    }
    expect(got[0]).toBe(1);
  });

  it("a week spent on the way: one night for the restart, and none for the shift it sets out in", () => {
    const got: number[] = [];
    for (const on of [false, true]) {
      const { w, c, truck } = scene(on, true, "DAL");
      // A fresh day (reset long past), an hour of the week's hours left.
      truck.shiftStartT = w.t - 30 * HOUR;
      truck.offDutySinceT = w.t - 20 * HOUR;
      truck.shiftDrivenMin = 0;
      truck.cycleMin = cycleLimitMin(w, truck) - HOUR;
      truck.cycleLastT = w.t - 20 * HOUR;
      const l = load(w, truck, "ATL");
      expect(l.miles).toBeGreaterThan(700);
      const read = loadStops(w, truck, l, 0).nights;
      const ledger = ledgerNights(w, c, truck, l);
      expect(ledger).toBe(1);
      got.push(read);
      if (on) expect(read).toBe(ledger);
    }
    expect(got[0]).toBe(2);
  });

  it("an empty run reads the same clocks", () => {
    for (const on of [false, true]) {
      const { w, truck } = scene(on, true, "DAL");
      truck.shiftStartT = w.t - 5 * HOUR;
      truck.restShiftT = truck.shiftStartT;
      truck.shiftDrivenMin = legalDrivingMin(w, truck) - 120;
      truck.offDutySinceT = w.t;
      truck.breakShiftT = truck.shiftStartT;
      expect(emptyRunStops(w, truck, 6, 300).nights).toBe(on ? 0 : 1);
    }
  });
});

describe("dispatcher.limits.legCash.offDutyClock: a test world, every night a clock's", () => {
  /**
   * Eight companies of a person's at the open starters among the stand-ins, each truck standing idle with nothing booked
   * booking by hand the nearest open load of its trailer within 200 empty miles; the reader read just before, the ledger's
   * nights counted until the delivery. A load that is stolen on the way, or whose pickup closed before the truck reached it,
   * ends its leg short of the nights read for the whole of it, so it is not a leg here.
   */
  function legs(live: EconomyConfig, seed: number, days: number): { read: number; ledger: number }[] {
    const cfg = cfgWith(true, plainOf(live));
    const w = createWorld({ cfg, net: buildNetwork(hubs, live), feeds: { ...neutralFeeds, cycle: syntheticCassCycle({ seed }) }, seed, test: true, keepLedgerEntries: true });
    const homes = w.net.starterIdx.filter((i) => hubOpen(w, i)).map((i) => w.net.hubs[i]!.id);
    populate(w, { freeOwnerOperators: cfg.population.humansOnly.standIns, fleets: 0, brokers: 0, homes, standIns: true });
    const mine: { c: Company; truck: Truck }[] = [];
    for (const [hub, reefer] of [["DAL", false], ["HOU", false], ["ATL", false], ["MEM", false], ["DAL", true], ["HOU", true], ["ATL", true], ["MEM", true]] as const) {
      const c = formCompany(w, { name: `P ${hub}`, role: "carrier", homeHubId: hub, strategy: `player:${hub}${reefer}`, orders: [], freePath: true, human: true, ...(reefer ? { trailer: "reefer" as const } : {}) });
      c.firstHandBidDay = 0;
      c.minBrokerCredit = 0;
      mine.push({ c, truck: w.trucksByCompany.get(c.id)![0]! });
    }
    const out: { read: number; ledger: number }[] = [];
    const open = new Map<number, { loadId: number; read: number; from: number }>();
    const done = new Set<number>();
    w.listener = (e) => {
      if (e.kind === "delivered") done.add(e.loadId);
    };
    for (let h = 0; h < days * 24; h++) {
      for (const { c, truck: t } of mine) {
        if (open.has(t.id) || t.status !== "idle" || t.loadId !== null || t.nextLoadId !== undefined || !crewed(t) || resting(w, t)) continue;
        const cands = [...w.loads.values()]
          .filter((l) => l.status === "open" && l.equipment === t.trailer)
          .map((l) => ({ l, dh: l.originPlace === t.place ? 0 : Math.round(placeLegMiles(w, t.place, l.originPlace)) }))
          .filter((x) => x.dh <= 200)
          .sort((a, b) => a.dh - b.dh || a.l.id - b.l.id);
        for (const { l, dh } of cands.slice(0, 6)) {
          const read = loadStops(w, t, l, dh).nights;
          if (!applyAction(w, c.id, { type: "book_load", truckId: t.id, loadId: l.id }).ok) continue;
          if (t.loadId === l.id) open.set(t.id, { loadId: l.id, read, from: w.ledger.entries.length });
          break;
        }
      }
      stepHour(w, ruleBotHook);
      for (const { truck: t } of mine) {
        const o = open.get(t.id);
        if (!o || (t.loadId === o.loadId && w.loads.get(o.loadId)?.status !== "delivered")) continue;
        open.delete(t.id);
        if (!done.delete(o.loadId)) continue;
        const ledger = w.ledger.entries.slice(o.from).filter((e) => e.ref === `rest:${t.id}` && e.to === "sink:idle_fuel").length;
        out.push({ read: o.read, ledger });
      }
    }
    return out;
  }

  it("on the live set as it ran before 2026-12-25, the reader's nights equal the ledger's on every leg of six 30-day worlds", () => {
    const before = liveBefore20261225();
    const all = [1, 2, 3, 4, 5, 6].flatMap((seed) => legs(before, seed, 30));
    expect(all.length).toBeGreaterThan(500);
    expect(all.filter((x) => x.read !== x.ledger)).toEqual([]);
    expect(all.filter((x) => x.ledger > 0).length).toBeGreaterThan(250);
  }, 600_000);

  it.each(WAYS)("on the live set, %s, over the same six 30-day worlds, the reader's nights equal the ledger's on at least 99 legs in 100, and no leg differs by more than one night", (_, way) => {
    // The reader takes the driver's fatigue as it stands when the load is taken for the whole run.
    const all = [1, 2, 3, 4, 5, 6].flatMap((seed) => legs(liveWith(way), seed, 30));
    expect(all.length).toBeGreaterThan(500);
    expect(all.filter((x) => x.ledger > 0).length).toBeGreaterThan(250);
    expect(all.filter((x) => x.read === x.ledger).length).toBeGreaterThanOrEqual(0.99 * all.length);
    expect(all.filter((x) => Math.abs(x.read - x.ledger) > 1)).toEqual([]);
  }, 600_000);
});

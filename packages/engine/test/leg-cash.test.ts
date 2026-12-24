import { describe, expect, it } from "vitest";
import { applyLevers, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import {
  addTruck,
  applyAction,
  cashCostsFd,
  companyAccount,
  createWorld,
  emptyRunCost,
  emptyRunStops,
  formCompany,
  fuelPrice,
  legCash,
  loadLegCash,
  loadStops,
  newStaff,
  ownerDrawFd,
  stepHour,
  expectedRepairPerMile,
  wagesFor,
  type Company,
  type Load,
  type Truck,
  type World,
} from "../src/index.js";
import { emptyMiles, placeRoute, placeToll, seatDriver } from "../src/world.js";

/**
 * dispatcher.limits.legCash: the cash a leg takes, read as the ledger posts it (trips.ts legCash, loadLegCash), held to what
 * the ledger moves for a load booked through the order path and an empty run, for an owner-driven truck, a hired driver's
 * and a leased one; and labor.owner.drawOwnShare: a team's draw is the owner's own share of its pay.
 */
const LIVE = gameRunWorld(); // a world of the game's companies, as the live levers ran before 2026-12-23 (game-run-world.ts)
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const COST_SINKS = ["sink:fuel", "sink:idle_fuel", "sink:reefer_fuel", "sink:driver_wages", "sink:maintenance", "sink:parts", "sink:tolls", "sink:sales_tax", "sink:repairs", "sink:road_service"];

function cfgWith(more: Record<string, unknown> = {}): EconomyConfig {
  return applyLevers({ ...LIVE, seasonClose: { ...LIVE.seasonClose, enabled: false } }, { "breakdowns.per1000MiNew": 0, "dispatcher.limits.legCash.enabled": true, "labor.owner.drawStays": true, ...more });
}

type Kind = "owner" | "hired" | "leased";

/** A person's company at `home` with one truck (a van unless `trailer` says): owned and owner-driven, owned with a hired driver, or leased and owner-driven. */
function setUp(kind: Kind, home: string, cfg: EconomyConfig = cfgWith(), trailer: "van" | "reefer" = "van") {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 7, keepLedgerEntries: true });
  const c: Company = formCompany(w, { name: "Me", role: "carrier", homeHubId: home, strategy: "test", orders: [], freePath: false, human: true });
  c.firstHandBidDay = 0;
  c.authority.since -= 400;
  c.authority.status = "active";
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 300_000, "test");
  const truck = addTruck(w, c, kind === "leased" ? "npc" : "owned", "workhorse", trailer);
  let s = kind === "hired" ? undefined : w.staffByCompany.get(c.id)!.find((x) => x.owner);
  if (!s) {
    s = newStaff(w, "driver", 0.6, 0.6);
    s.status = "employed";
    s.companyId = c.id;
    s.pay = 0.6;
    w.staffByCompany.get(c.id)!.push(s);
  }
  seatDriver(w, s, truck);
  const h = hubIdx(home);
  truck.place = truck.targetPlace = PLACE_OF_HUB[h]!;
  truck.hub = truck.targetHub = h;
  // The night's stop on a site or the shoulder: no night in a town mid-leg, which would start the leg again.
  if (w.cfg.businesses.parking.stopInTown) expect(applyAction(w, c.id, { type: "set_night_stop", choice: "shoulder" }).ok).toBe(true);
  return { w, c, truck };
}

/**
 * What left the company's cash on its costs from ledger entry `from` on (the leg's nights' idling and a reefer's unit
 * parked among them, each also by itself), and the gallons it burned, driving and standing.
 */
function ledgerCosts(w: World, c: Company, from: number, galBefore: number) {
  const acct = companyAccount(c.id);
  let costs = 0;
  let idleFuel = 0;
  let reeferFuel = 0;
  let nights = 0;
  let taxed = 0;
  for (const e of w.ledger.entries.slice(from)) {
    if (e.from !== acct) continue;
    if (COST_SINKS.includes(e.to) || e.to.startsWith("co:")) costs += e.amount;
    if (e.to === "sink:idle_fuel") {
      idleFuel += e.amount;
      nights++;
    }
    if (e.to === "sink:reefer_fuel") reeferFuel += e.amount;
    if (e.to === "sink:fuel_tax") taxed += e.amount;
  }
  const k = w.cfg.costs.fuelTax;
  const gallons = c.fuelGalMonth - galBefore + (k.enabled ? taxed / k.perGal : 0);
  return { costs, gallons, fuelTax: k.enabled ? gallons * k.perGal : 0, idleFuel, reeferFuel, nights };
}

/** The longest open load of `eq` picked up at a hub other than the truck's, within `maxDh` of it and `maxMi` long (at least `minMi`). */
function pickLoad(w: World, c: Company, truck: Truck, maxDh: number, maxMi: number, eq: "van" | "reefer" = "van", minMi = 0): Load {
  const open = [...w.loads.values()].filter((l) => l.status === "open" && l.equipment === eq && !l.hold && l.tenderedTo === 0 && l.vet === 0 && l.hot === 0 && l.origin !== truck.hub && l.miles <= maxMi && l.miles >= minMi);
  // A pickup leg with tolls of its own, other than the loaded leg's, so the reader's tolls are the ledger's and no other.
  const near = open.filter((l) => emptyMiles(w, c, truck.place, l.originPlace) <= maxDh && placeToll(w, truck.place, l.originPlace) > 0 && Math.abs(placeToll(w, truck.place, l.originPlace) - l.routeTollFd) > 5);
  near.sort((a, b) => b.miles - a.miles || a.id - b.id);
  return near[0]!;
}

describe("dispatcher.limits.legCash: the reader against the ledger", () => {
  it("is off in the base config and on in the live levers since 2026-12-23, and set by its path", () => {
    expect(withLiveLevers().dispatcher.limits.legCash?.enabled ?? false).toBe(true);
    expect(LIVE.dispatcher.limits.legCash?.enabled ?? false).toBe(false);
    expect(cfgWith().dispatcher.limits.legCash?.enabled).toBe(true);
    expect(withLiveLevers().labor.owner.drawOwnShare?.enabled ?? false).toBe(true);
    expect(LIVE.labor.owner.drawOwnShare?.enabled ?? false).toBe(false);
  });

  for (const kind of ["owner", "hired", "leased"] as const) {
    it(`a load booked by the order path and an empty run: the reader is what the ledger takes, within rounding (${kind})`, () => {
      const { w, c, truck } = setUp(kind, "PHL");
      for (let i = 0; i < 30; i++) stepHour(w);
      const load = pickLoad(w, c, truck, 200, 400);
      expect(load).toBeDefined();
      const dh = emptyMiles(w, c, truck.place, load.originPlace);
      const read = loadLegCash(w, truck, load, dh);
      const tollsToPickup = placeToll(w, truck.place, load.originPlace);
      expect(cashCostsFd(w, truck, load, dh, tollsToPickup)).toBeCloseTo(read.totalFd, 9);
      // Every part the ledger posts is read: the loaded leg's tolls (the pickup leg's own are not posted), the fuel tax.
      expect(read.tollsFd).toBeCloseTo(load.routeTollFd * Math.min(1, load.miles / placeRoute(w, load.originPlace, load.destPlace)!.miles), 9);
      expect(read.fuelTaxFd).toBeGreaterThan(0);
      expect(read.drawFd > 0).toBe(kind !== "hired");
      const from = w.ledger.entries.length;
      const gal = c.fuelGalMonth;
      expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: load.id }).ok).toBe(true);
      for (let h = 0; h < 24 * 6 && (truck.loadId !== null || truck.status !== "idle"); h++) stepHour(w);
      expect(load.status).toBe("delivered");
      const got = ledgerCosts(w, c, from, gal);
      const total = got.costs + got.fuelTax;
      expect(Math.abs(total - read.totalFd)).toBeLessThanOrEqual(Math.max(0.5, 0.002 * total));
      expect(Math.abs(got.gallons - read.gallons)).toBeLessThanOrEqual(0.002 * got.gallons);
      // The empty run to another hub, by the order path.
      const back = truck.hub === hubIdx("PHL") ? hubIdx("BAL") : hubIdx("PHL");
      const run = emptyRunCost(w, truck, truck.hub, back);
      // With the switch off the run's cash is as before: the same less the fuel tax and the nights' idling (no repairs with
      // breakdowns off).
      const off = emptyRunCost({ ...w, cfg: applyLevers(w.cfg, { "dispatcher.limits.legCash.enabled": false }) } as World, truck, truck.hub, back);
      const leg = legCash(w, truck, { emptyMi: run.mi, loadedMi: 0, route: placeRoute(w, truck.place, PLACE_OF_HUB[back]!), legMi: run.mi, billHub: truck.hub, stops: emptyRunStops(w, truck, run.hours, run.mi) });
      expect(run.cashFd).toBeCloseTo(leg.totalFd, 9);
      expect(off.cashFd).toBeCloseTo(leg.totalFd - leg.fuelTaxFd - leg.idleFuelFd, 6);
      const from2 = w.ledger.entries.length;
      const gal2 = c.fuelGalMonth;
      expect(applyAction(w, c.id, { type: "reposition_truck", truckId: truck.id, hubId: w.net.hubs[back]!.id }).ok).toBe(true);
      for (let h = 0; h < 24 * 4 && truck.status !== "idle"; h++) stepHour(w);
      expect(truck.hub).toBe(back);
      const got2 = ledgerCosts(w, c, from2, gal2);
      const total2 = got2.costs + got2.fuelTax;
      expect(Math.abs(total2 - run.cashFd)).toBeLessThanOrEqual(Math.max(0.5, 0.002 * total2));
    }, 60_000);
  }

  /** The longest open load of `eq` picked up at another hub within 200 mi of the truck, `minMi` to `maxMi` long, that `ok` takes. */
  function longLoad(w: World, c: Company, truck: Truck, eq: "van" | "reefer", minMi: number, maxMi: number, ok: (l: Load) => boolean): Load | undefined {
    const open = [...w.loads.values()].filter((l) => l.status === "open" && l.equipment === eq && !l.hold && l.tenderedTo === 0 && l.vet === 0 && l.hot === 0 && l.origin !== truck.hub && l.miles >= minMi && l.miles <= maxMi && emptyMiles(w, c, truck.place, l.originPlace) <= 200);
    open.sort((a, b) => b.miles - a.miles || a.id - b.id);
    return open.find(ok);
  }

  /** Books `load` for the truck by the order path and steps the world until it is delivered; what the ledger took for it. */
  function haul(w: World, c: Company, truck: Truck, load: Load) {
    const from = w.ledger.entries.length;
    const gal = c.fuelGalMonth;
    expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: load.id }).ok).toBe(true);
    for (let h = 0; h < 24 * 8 && (truck.loadId !== null || truck.status !== "idle"); h++) stepHour(w);
    expect(load.status).toBe("delivered");
    return ledgerCosts(w, c, from, gal);
  }

  it("a van load with a night's stop and an empty run with nights: the nights' idling and its fuel tax are what the ledger takes", () => {
    const { w, c, truck } = setUp("owner", "PHL");
    for (let i = 0; i < 30; i++) stepHour(w);
    const load = longLoad(w, c, truck, "van", 500, 900, (l) => loadStops(w, truck, l, emptyMiles(w, c, truck.place, l.originPlace)).nights === 1)!;
    expect(load).toBeDefined();
    const dh = emptyMiles(w, c, truck.place, load.originPlace);
    const read = loadLegCash(w, truck, load, dh);
    const idleGal = w.cfg.costs.idleFuelGalPerDay;
    expect(read.idleFuelFd).toBeCloseTo(idleGal * fuelPrice(w), 9);
    expect(read.reeferFuelFd).toBe(0);
    const got = haul(w, c, truck, load);
    expect(got.nights).toBe(1);
    expect(got.idleFuel).toBeCloseTo(read.idleFuelFd, 2);
    const total = got.costs + got.fuelTax;
    expect(Math.abs(total - read.totalFd)).toBeLessThanOrEqual(Math.max(0.5, 0.002 * total));
    expect(Math.abs(got.gallons - read.gallons)).toBeLessThanOrEqual(0.002 * got.gallons);
    // An empty run home that takes two nights, by the order path.
    const home = hubIdx("PHL");
    const run = emptyRunCost(w, truck, truck.hub, home);
    const stops = emptyRunStops(w, truck, run.hours, run.mi);
    const leg = legCash(w, truck, { emptyMi: run.mi, loadedMi: 0, route: placeRoute(w, truck.place, PLACE_OF_HUB[home]!), legMi: run.mi, billHub: truck.hub, stops });
    expect(run.cashFd).toBeCloseTo(leg.totalFd, 9);
    expect(leg.idleFuelFd).toBeCloseTo(stops.nights * idleGal * fuelPrice(w), 9);
    const nights = stops.nights;
    const from = w.ledger.entries.length;
    const gal = c.fuelGalMonth;
    expect(applyAction(w, c.id, { type: "reposition_truck", truckId: truck.id, hubId: w.net.hubs[home]!.id }).ok).toBe(true);
    for (let h = 0; h < 24 * 5 && truck.status !== "idle"; h++) stepHour(w);
    expect(truck.hub).toBe(home);
    const got2 = ledgerCosts(w, c, from, gal);
    expect(got2.nights).toBe(nights);
    expect(nights).toBeGreaterThanOrEqual(1);
    const total2 = got2.costs + got2.fuelTax;
    expect(Math.abs(total2 - run.cashFd)).toBeLessThanOrEqual(Math.max(0.5, 0.002 * total2));
  }, 60_000);

  it("a reefer load: its unit at the night and at the receiver's gate, the night's idling and their fuel tax are what the ledger takes", () => {
    const { w, c, truck } = setUp("owner", "PHL", cfgWith(), "reefer");
    for (let i = 0; i < 30; i++) stepHour(w);
    const ops = w.cfg.equipmentOps;
    const slotMid = ((w.cfg.docks.appointment.nextSlotHours[0] + w.cfg.docks.appointment.nextSlotHours[1]) / 2) * 60;
    // One loaded night and an arrival ahead of the slot (a missed slot's wait is drawn; the reader takes its middle).
    const ok = (l: Load) => {
      const s = loadStops(w, truck, l, emptyMiles(w, c, truck.place, l.originPlace));
      return s.loadedNights === 1 && s.nights === 1 && s.gateMin > 0 && s.gateMin !== slotMid;
    };
    const load = longLoad(w, c, truck, "reefer", 300, 700, ok)!;
    expect(load).toBeDefined();
    const dh = emptyMiles(w, c, truck.place, load.originPlace);
    const stops = loadStops(w, truck, load, dh);
    const read = loadLegCash(w, truck, load, dh);
    const price = fuelPrice(w);
    expect(read.reeferFuelFd).toBeCloseTo(((ops.nightHours * 60 + stops.gateMin) / 60) * ops.reeferUnitGalPerHour * price, 9);
    const got = haul(w, c, truck, load);
    expect(got.nights).toBe(1);
    expect(got.idleFuel).toBeCloseTo(read.idleFuelFd, 2);
    // The unit at the gate runs while the truck waits for its slot, which the loading's drawn minutes move: the reader
    // takes their middle, so the unit's fuel is within half their range of the ledger's, and the total by that more.
    const [lo, hi] = w.cfg.dwell.loadMinutes;
    const spread = (((hi - lo) / 2) / 60) * ops.reeferUnitGalPerHour * price * (1 + (w.cfg.costs.fuelTax.enabled ? w.cfg.costs.fuelTax.perGal / price : 0));
    expect(got.reeferFuel).toBeGreaterThan(0);
    expect(Math.abs(got.reeferFuel - read.reeferFuelFd)).toBeLessThanOrEqual(spread);
    const total = got.costs + got.fuelTax;
    expect(Math.abs(total - read.totalFd)).toBeLessThanOrEqual(Math.max(0.5, 0.002 * total) + spread);
    // Off the reader's own parts, the rest is the leg as before.
    expect(read.totalFd - read.idleFuelFd - read.reeferFuelFd).toBeCloseTo(read.fuelFd + read.fuelTaxFd + read.maintenanceFd + read.repairsFd + read.tollsFd + read.wagesFd, 9);
  }, 60_000);

  it("a truck spec with no clocks or place is read with no nights, as before", () => {
    const { w, c, truck } = setUp("owner", "PHL", cfgWith(), "reefer");
    for (let i = 0; i < 30; i++) stepHour(w);
    const load = longLoad(w, c, truck, "reefer", 300, 1500, () => true)!;
    const spec = { tier: truck.tier, trailer: truck.trailer, odometer: truck.odometer, milesSinceRebuild: truck.milesSinceRebuild, rebuilds: truck.rebuilds, wagePerMile: truck.wagePerMile, lease: truck.lease, driverSkill: truck.driverSkill, maintPolicyMult: truck.maintPolicyMult };
    const bare = loadLegCash(w, spec, load, 100);
    expect(bare.idleFuelFd).toBe(0);
    expect(bare.reeferFuelFd).toBe(0);
  });

  it("expected repairs: an owned truck's at road service's price with the sales tax; none for a leased one", () => {
    for (const kind of ["owner", "leased"] as const) {
      const { w, truck } = setUp(kind, "PHL", cfgWith({ "breakdowns.per1000MiNew": LIVE.breakdowns.per1000MiNew }));
      const flat = legCash(w, truck, { emptyMi: 300, loadedMi: 0, route: null, legMi: 300, billHub: truck.hub });
      if (kind === "leased") {
        expect(flat.repairsFd).toBe(0);
        continue;
      }
      const list = expectedRepairPerMile(w.cfg, truck) * 300 * (w.cfg.businesses.enabled ? w.cfg.businesses.roadService.npcMarkup : 1);
      expect(list).toBeGreaterThan(0);
      expect(flat.repairsFd).toBeCloseTo(list * (1 + (w.cfg.costs.salesTax.enabled ? w.cfg.costs.salesTax.pct : 0)), 9);
      expect(flat.totalFd).toBeCloseTo(flat.fuelFd + flat.fuelTaxFd + flat.maintenanceFd + flat.repairsFd + flat.tollsFd + flat.wagesFd, 9);
    }
  });
});

describe("labor.owner.drawOwnShare: a team with the owner in a seat", () => {
  /** The owner's van with a hired co-driver (`ownerLeads`) or the owner as co-driver behind a hired driver; drawOwnShare `on`. */
  function team(on: boolean, ownerLeads: boolean) {
    const s = setUp("owner", "PHL", cfgWith({ "labor.owner.drawOwnShare.enabled": on }));
    const { w, c, truck } = s;
    const owner = w.staff[truck.driverId - 1]!;
    const hired = newStaff(w, "driver", 0.6, 0.6);
    hired.status = "employed";
    hired.companyId = c.id;
    hired.pay = 0.62;
    w.staffByCompany.get(c.id)!.push(hired);
    if (!ownerLeads) {
      seatDriver(w, hired, truck);
      seatDriver(w, owner, truck, true);
    } else seatDriver(w, hired, truck, true);
    expect(truck.coDriverId).not.toBe(0);
    return { ...s, owner, hired };
  }

  it("the draw is the owner's own share of the team's pay with the switch on; off, all of it at the wheel and none as co-driver", () => {
    for (const on of [false, true]) {
      for (const ownerLeads of [true, false]) {
        const { w, truck, owner, hired } = team(on, ownerLeads);
        const share = w.cfg.labor.driver.teamPayShare;
        expect(truck.wagePerMile).toBeCloseTo((owner.pay + hired.pay) * share, 12);
        const all = wagesFor(w.cfg, truck, 500);
        const own = wagesFor(w.cfg, { wagePerMile: owner.pay * share, trailer: truck.trailer }, 500);
        expect(ownerDrawFd(w, truck, 500)).toBeCloseTo(on ? own : ownerLeads ? all : 0, 9);
        // The reader follows it: what leaves is the rest of the team's pay.
        const leg = legCash(w, truck, { emptyMi: 500, loadedMi: 0, route: null, legMi: 500, billHub: truck.hub });
        expect(leg.drawFd).toBeCloseTo(on ? own : ownerLeads ? all : 0, 9);
        expect(leg.wagesFd).toBeCloseTo(all - leg.drawFd, 9);
      }
    }
  });

  it("the ledger posts the other driver's share as wages with the switch on, and the reader is what it posts, both ways", () => {
    for (const on of [false, true]) {
      const { w, c, truck, hired } = team(on, true);
      for (let i = 0; i < 30; i++) stepHour(w);
      const load = pickLoad(w, c, truck, 200, 400);
      const dh = emptyMiles(w, c, truck.place, load.originPlace);
      const read = loadLegCash(w, truck, load, dh);
      const from = w.ledger.entries.length;
      const gal = c.fuelGalMonth;
      expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: load.id }).ok).toBe(true);
      for (let h = 0; h < 24 * 6 && (truck.loadId !== null || truck.status !== "idle"); h++) stepHour(w);
      expect(load.status).toBe("delivered");
      const wages = w.ledger.entries.slice(from).filter((e) => e.from === companyAccount(c.id) && e.to === "sink:driver_wages").reduce((x, e) => x + e.amount, 0);
      const coShare = wagesFor(w.cfg, { wagePerMile: hired.pay * w.cfg.labor.driver.teamPayShare, trailer: truck.trailer }, dh + load.miles);
      expect(wages).toBeCloseTo(on ? coShare : 0, 1); // the ledger posts whole cents
      expect(read.wagesFd).toBeCloseTo(wages, 1);
      const got = ledgerCosts(w, c, from, gal);
      expect(Math.abs(got.costs + got.fuelTax - read.totalFd)).toBeLessThanOrEqual(Math.max(0.5, 0.002 * (got.costs + got.fuelTax)));
    }
  }, 60_000);
});

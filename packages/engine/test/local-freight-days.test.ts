import { describe, expect, it } from "vitest";
import { applyLevers, withLiveLevers, type Equipment } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, type Network } from "@lanes/data";
import { botState, populate, restoreBotState, ruleBotHook, type BotState } from "@lanes/agents";
import {
  cityFloorDay,
  cityLoadsAtOne,
  cityLoadsAtOneFor,
  cityMult,
  countedTrucks,
  createTruck,
  createWorld,
  decodeWorld,
  encodeWorld,
  followTarget,
  formCompany,
  loadsAtOne,
  placeOpen,
  stepHour,
  type World,
} from "@lanes/engine";

/**
 * freight.localFreight at the config's own values, the switch on, played hour by hour through the engine's step with rule
 * bots at the wheel: what holds at every day's end over a month and a half, a seed run twice, and a saved world restored in
 * the middle of an opening, at a floor and at a ceiling. The rule's parts are in local-freight.test.ts.
 */
const CFG = applyLevers(withLiveLevers(), { "freight.localFreight.enabled": true });
const RULE = CFG.freight.localFreight!;
const net = buildNetwork(hubs, CFG);
const H = net.hubs.length;
const DAYS = CFG.time.daysPerMonth;
const TRAILERS: Equipment[] = ["van", "reefer", "flatbed"];
const FAR = net.hubs.findIndex((h) => h.id === "FAR");
const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);

function world(seed: number, on: Network = net): World {
  const w = createWorld({ cfg: CFG, net: on, feeds: neutralFeeds, seed });
  populate(w, { freeOwnerOperators: 30, fleets: 3, brokers: 2 });
  return w;
}
const hours = (w: World, n: number): void => {
  for (let h = 0; h < n; h++) stepHour(w, ruleBotHook);
};
/** A company in Fargo, where nobody is based, with more trucks than the city's ceiling holds loads for. */
const fargo = (w: World): void => {
  const c = formCompany(w, { name: "Fargo Freight", role: "carrier", homeHubId: "FAR", strategy: "test", orders: [], freePath: true });
  for (let k = 0; k < 40; k++) createTruck(w, c, "owned", "workhorse", "van");
};
const loadsDay = (w: World, i: number): number => cityMult(w, i) * cityLoadsAtOne(w, i);

describe("a month and a half of days", () => {
  it("at every day's end each city is between its floor and its ceiling, moves within its caps, and the cities add up to the nation; the board gets the loads planned", () => {
    const w = world(21);
    let planned = 0;
    let posted = 0;
    let settled = 0;
    let shut = 0;
    for (let d = 0; d < 45; d++) {
      const before = w.localFreight ? { ...w.localFreight, base: net.hubs.map((_, i) => cityLoadsAtOne(w, i)) } : null;
      for (let h = 0; h < 24; h++) {
        const round = w.round;
        if (h === 23) planned += sum(Array.from(w.emission.hubExpectedToday)); // the day's two rounds, before the day's end takes them
        hours(w, 1);
        if (w.round === round) continue;
        for (const l of w.loads.values()) {
          if (l.postedRound !== w.round || l.contractId !== 0) continue;
          posted++;
          if (!placeOpen(w, l.originPlace) || !placeOpen(w, l.destPlace)) shut++;
        }
      }
      if (d === 9) fargo(w);
      const s = w.localFreight!;
      expect(s.day).toBe(d);
      const opening = (i: number): boolean => s.first[i] !== null && d - s.first[i]! < RULE.openingDays;
      for (let i = 0; i < H; i++) {
        const base = cityLoadsAtOne(w, i);
        const floor = Math.min(RULE.fullWorld, cityFloorDay(w, i) / base);
        expect(s.mult[i]).toBeGreaterThanOrEqual(floor - 1e-12);
        expect(s.mult[i]).toBeLessThanOrEqual(RULE.fullWorld);
        expect(s.called[i]).toBeGreaterThanOrEqual(0);
        expect(s.called[i]).toBeLessThanOrEqual(1);
        expect(sum(TRAILERS.map((eq) => cityMult(w, i, eq) * cityLoadsAtOneFor(w, i, eq)))).toBeCloseTo(loadsDay(w, i), 9);
        if (before && before.base[i] === base && !opening(i) && !(s.first[i] !== null && d - s.first[i]! === RULE.openingDays)) {
          const was = before.mult[i]!;
          expect(s.mult[i]! - was).toBeLessThanOrEqual(Math.max((was * RULE.growthCapPerMonth) / DAYS, RULE.stepLoadsDay / base) + 1e-12);
          expect(was - s.mult[i]!).toBeLessThanOrEqual(Math.max((was * RULE.fallCapPerMonth) / DAYS, RULE.stepLoadsDay / base) + 1e-12);
          settled++;
        }
      }
      expect(w.freightFollow!.mult * loadsAtOne(w)).toBeCloseTo(sum(net.hubs.map((_, i) => loadsDay(w, i))), 6);
      expect(w.freightFollow!.counted).toBeCloseTo(sum(s.counted), 9);
      expect(w.freightFollow!.target).toBe(followTarget(w, d));
      if (net.hubs.every((_, i) => !opening(i))) expect(sum(s.counted)).toBeCloseTo(countedTrucks(w), 9);
    }
    expect(settled).toBeGreaterThan(40 * 45);
    expect(w.localFreight!.first[FAR]).toBe(10);
    expect(net.hubs.every((_, i) => w.localFreight!.first[i] === null || 44 - w.localFreight!.first[i]! >= RULE.openingDays)).toBe(true);
    expect(shut).toBe(0);
    expect(posted).toBeGreaterThan(9000);
    expect(Math.abs(posted / planned - 1)).toBeLessThan(0.03);
  }, 240_000);
});

describe("the same world again", () => {
  const enc = (w: World): string => encodeWorld(w, botState(w));
  function restore(w: World, on: Network): World {
    const { w: r, extras } = decodeWorld(enc(w), { cfg: w.cfg, net: on, feeds: w.feeds });
    restoreBotState(r, extras as BotState);
    return r;
  }

  it("a seed run twice is the same world byte for byte at every day's end, and one saved and restored mid-opening, at a floor and at a ceiling goes on as it", () => {
    const again = buildNetwork(hubs, CFG);
    const w = world(77);
    const two = world(77, again);
    const saved: World[] = [];
    for (let d = 0; d < 34; d++) {
      for (const x of [w, two, ...saved]) hours(x, 24);
      const now = enc(w);
      for (const x of [two, ...saved]) expect(enc(x) === now).toBe(true);
      if (d === 4) for (const x of [w, two]) fargo(x);
      if (d === 7 || d === 31) saved.push(restore(w, again)); // each stepped on from there, never restored again
      if (d !== 7) continue;
      const s = w.localFreight!;
      expect(s.first[FAR]).toBe(5);
      expect(s.mult[FAR]).toBe(RULE.fullWorld);
      const quiet = net.hubs.findIndex((_, i) => s.counted[i] === 0);
      expect(quiet).toBeGreaterThanOrEqual(0);
      expect(loadsDay(w, quiet)).toBeCloseTo(cityFloorDay(w, quiet), 9);
    }
    const s = w.localFreight!;
    expect(s.first.filter((x) => x === 0).length).toBeGreaterThan(3); // their openings ended on day 30
    expect(s.day - s.first[FAR]!).toBeLessThan(RULE.openingDays);
  }, 240_000);

  it("another seed is another world", () => {
    const [a, b] = [world(77), world(78)];
    for (const x of [a, b]) hours(x, 24);
    expect(enc(a) === enc(b)).toBe(false);
  });
});

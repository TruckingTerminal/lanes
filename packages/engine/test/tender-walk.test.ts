import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, gameRunConfig, LIVE_LEVERS, withLiveLevers } from "@lanes/config";
import { botState, populate, restoreBotState, ruleBotHook, type BotState } from "@lanes/agents";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import {
  applyAction, bookLoad, companyAccount, createWorld, decodeWorld, encodeWorld, fallOffFdNow, formCompany, giveUp, openWindow, ownFloor, partnerOf, raiseCeiling, stakeDiscount, stepHour, tenderedRate, urgencyStep,
  type Company, type Load, type Truck, type World,
} from "../src/index.js";
import { EVERY_CITY_OPEN } from "./freight-ways.js";
import { gameRunWorld } from "./game-run-world.js";

/**
 * The walk of a shipper's tender to a person's brokerage in the last rounds before its pickup closes (brokerage.tenderWalk,
 * windows.ts walkTender), on set-up loads and in worlds played hour by hour.
 */
const LIVE = gameRunWorld();
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const [DAL, HOU] = [hubIdx("DAL"), hubIdx("HOU")];
const QUIET = { "breakdowns.per1000MiNew": 0, "token.payment.factoring.contract.enabled": false, "brokerRisk.defaultRate": 0 };
/** On, with no limit on the shipper's pay; on, as it comes (overOwn 1); on, with the pay never raised. */
const WALK = { "brokerage.tenderWalk.enabled": true, "brokerage.tenderWalk.overOwn": null };
const TO_OWN = { "brokerage.tenderWalk.enabled": true };
/** Off, its numbers at the base config's, for a world on the live levers, which have it on. */
const OFF = { "brokerage.tenderWalk.enabled": false, "brokerage.tenderWalk.overOwn": 1, "brokerage.tenderWalk.minPassOn": 0 };
const NO_RAISE = { ...TO_OWN, "brokerage.tenderWalk.overOwn": 0 };
/** On, with no limit, and the pay raised only where the ceiling is at least 0.9 of what the shipper's own load has. */
const PASS_ON = { ...WALK, "brokerage.tenderWalk.minPassOn": 0.9 };

function world(levers: Record<string, unknown> = {}): World {
  const w = createWorld({ cfg: applyLevers(LIVE, { ...QUIET, ...levers }), net, feeds: neutralFeeds, seed: 6 });
  w.loads.clear();
  return w;
}

function company(w: World, role: "carrier" | "broker", human: boolean, hub = "DAL"): Company {
  const c = formCompany(w, { name: `${role} ${w.companies.length}`, role, homeHubId: hub, strategy: "test", orders: [], freePath: role === "carrier", human });
  c.orders = role === "broker" ? [{ kind: "broker", marginPct: 0.1, maxOpenLoads: 6 }] : [];
  c.vetting = 0;
  c.authority.since -= 400;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  return c;
}

/** A van load of `broker`'s from Dallas to Houston: the shipper pays 3 a mile, the board shows Book now at 2 under a ceiling of 2.7. */
function load(w: World, broker: Company | null, over: Partial<Load> = {}): Load {
  const lane = net.lanes.find((x) => x.origin === DAL && x.dest === HOU)!;
  const l: Load = {
    id: w.nextLoadId++, laneId: lane.id, origin: DAL, dest: HOU, miles: lane.miles, equipment: "van",
    brokerId: broker?.id ?? null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 3, spotShipperRate: 2.6, refRate: 2.2, ceiling: 2.7, bookNow: 2,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: PLACE_OF_HUB[DAL]!, destPlace: PLACE_OF_HUB[HOU]!, appointmentT: 1e12, slotT: 0, routeHours: lane.miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...over,
  };
  w.loads.set(l.id, l);
  if (broker) broker.openBrokerLoads++;
  return l;
}

const step = (w: World, l: Load) => urgencyStep(w, l, raiseCeiling);
const price = (l: Load) => [l.shipperRate, l.ceiling, l.bookNow];
const vanOf = (w: World, c: Company): Truck => (w.trucksByCompany.get(c.id) ?? [])[0]!;
const UP = 1 + LIVE.board.rolloverCeilingStep;
const ROUNDS = LIVE.windows.urgencyRounds;

// --- Worlds played hour by hour -----------------------------------------------------------------

/** A world of `n` stand-ins on the live levers with the walk off unless `levers` turn it on, `warm` days in, with a person's company and its brokerage formed then. */
function played(levers: Record<string, unknown>, k: { n?: number; warm?: number; vet?: 0 | 1; seed?: number } = {}): { w: World; b: Company; c: Company } {
  const cfg = applyLevers(withLiveLevers(), { "unlockLadder.enabled": false, "unlockLadder.beta.enabled": false, ...EVERY_CITY_OPEN, ...OFF, ...levers });
  const w = createWorld({ cfg, net: buildNetwork(hubs, cfg), feeds: neutralFeeds, seed: k.seed ?? 4 });
  populate(w, { freeOwnerOperators: k.n ?? 60, fleets: 0, brokers: 0, standIns: true } as never);
  hours(w, (k.warm ?? 0) * 24);
  const c = formCompany(w, { name: "Owner", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 200_000, "test");
  expect(applyAction(w, c.id, { type: "form_brokerage", name: "Brokerage", capitalFd: 110_000 })).toEqual({ ok: true });
  const b = partnerOf(w, c)!;
  expect(applyAction(w, b.id, { type: "set_vetting", tier: k.vet ?? 0 })).toEqual({ ok: true });
  return { w, b, c };
}
function hours(w: World, n: number, each?: () => void): void {
  for (let h = 0; h < n; h++) {
    stepHour(w, ruleBotHook);
    each?.();
  }
}
const text = (w: World): string => encodeWorld(w, botState(w));

describe("the switch", () => {
  it("is off in the base config and in a world of the game's companies, and on in the live levers with no limit and a line at 85%, each value by its own path", () => {
    for (const cfg of [economyConfig, gameRunConfig(), LIVE]) expect(cfg.brokerage.tenderWalk).toEqual({ enabled: false, overOwn: 1, minPassOn: 0 });
    expect(withLiveLevers().brokerage.tenderWalk).toEqual({ enabled: true, overOwn: null, minPassOn: 0.85 });
    expect(Object.keys(LIVE_LEVERS).filter((p) => p.startsWith("brokerage.tenderWalk"))).toEqual(["brokerage.tenderWalk.enabled", "brokerage.tenderWalk.overOwn", "brokerage.tenderWalk.minPassOn"]);
  });
});

describe("brokerage.tenderWalk", () => {
  it("with no limit (overOwn null), each of the last rounds raises what the shipper pays and the ceiling by the same part, and Book now goes from where it opened to the ceiling", () => {
    const w = world(WALK);
    const l = load(w, company(w, "broker", true));
    for (let k = 1; k <= ROUNDS; k++) {
      expect(step(w, l)).toBe(true);
      expect(l.shipperRate).toBeCloseTo(3 * UP ** k, 9);
      expect(l.ceiling).toBeCloseTo(2.7 * UP ** k, 9);
      expect(1 - l.ceiling / l.shipperRate).toBeCloseTo(0.1, 9); // the margin it posted at
      expect(l.bookNow).toBeCloseTo(2 + ((l.ceiling - 2) * k) / ROUNDS, 9);
      expect(tenderedRate(l)).toBe(3);
    }
    expect(l.bookNow).toBeCloseTo(l.ceiling, 9);
    const last = price(l);
    expect(step(w, l)).toBe(false); // no more steps than rounds
    expect(price(l)).toEqual(last);
  });

  it("with no limit, walks as a load the shipper posts itself does: the same part of its opening price at each step", () => {
    const w = world(WALK);
    const own = load(w, null, { shipperRate: 2.7 });
    const tendered = load(w, company(w, "broker", true));
    for (let k = 1; k <= ROUNDS; k++) {
      step(w, own);
      step(w, tendered);
      expect(tendered.ceiling).toBeCloseTo(own.ceiling, 9);
      expect(tendered.bookNow).toBeCloseTo(own.bookNow, 9);
    }
  });

  it("overOwn 0: the shipper's pay and the ceiling never rise, and Book now goes from where it opened to the ceiling", () => {
    const w = world(NO_RAISE);
    const l = load(w, company(w, "broker", true));
    for (let k = 1; k <= ROUNDS; k++) {
      expect(step(w, l)).toBe(true);
      expect(l.shipperRate).toBe(3);
      expect(l.ceiling).toBe(2.7);
      expect(l.bookNow).toBeCloseTo(2 + (0.7 * k) / ROUNDS, 9);
    }
    expect("tenderedAt" in l).toBe(false); // nothing raised, so no other rate to keep
    const dear = load(w, [...w.companies].find((c) => c.role === "broker")!, { ceiling: 1.8, bookNow: 1.8 }); // posted under where Book now would open
    for (let k = 0; k < ROUNDS; k++) step(w, dear);
    expect(price(dear)).toEqual([3, 1.8, 1.8]);
  });

  it("overOwn 1, and absent: the pay rises by the step only as far as the ceiling the shipper's own load has that round; none where it's there already, a part where the step would pass it", () => {
    for (const levers of [TO_OWN, { "brokerage.tenderWalk": { enabled: true } }]) {
      const w = world(levers);
      const own = load(w, null, { shipperRate: 2.6, ceiling: 2.6 }); // the same haul, posted by the shipper itself
      const l = load(w, company(w, "broker", true));
      const pays: number[] = [];
      for (let k = 1; k <= ROUNDS; k++) {
        const was = l.shipperRate;
        step(w, own);
        expect(step(w, l)).toBe(true);
        expect(own.shipperRate).toBeCloseTo(2.6 * UP ** k, 9);
        expect(l.shipperRate).toBeCloseTo(Math.max(was, Math.min(was * UP, own.shipperRate)), 9);
        expect(1 - l.ceiling / l.shipperRate).toBeCloseTo(0.1, 9); // the margin it posted at
        expect(l.bookNow).toBeCloseTo(2 + ((l.ceiling - 2) * k) / ROUNDS, 9);
        expect(tenderedRate(l)).toBe(3);
        pays.push(l.shipperRate);
        if (k === 1) expect([l.shipperRate, l.ceiling, "tenderedAt" in l]).toEqual([3, 2.7, false]); // 2.86 on its own load: nothing raised
      }
      expect(pays[1]! / pays[0]!).toBeCloseTo((2.6 * UP * UP) / 3, 9); // 3.146: cut short of the step
      expect(pays[1]! / pays[0]!).toBeLessThan(UP);
      expect(pays.at(-1)).toBeCloseTo(own.shipperRate, 9);
    }
  });

  it("the limit goes by overOwn, and a load tendered under it rises by whole steps", () => {
    const w = world({ ...TO_OWN, "brokerage.tenderWalk.overOwn": 1.2 });
    const b = company(w, "broker", true);
    const [l, low] = [load(w, b), load(w, b, { shipperRate: 2, ceiling: 1.8, bookNow: 1.5 })];
    for (let k = 1; k <= ROUNDS; k++) {
      step(w, l);
      step(w, low);
      expect(l.shipperRate).toBeCloseTo(Math.min(3 * UP ** k, 1.2 * 2.6 * UP ** k), 9); // 3.12 at posting: over the 3 tendered, so whole steps
      expect(low.shipperRate).toBeCloseTo(2 * UP ** k, 9);
    }
  });

  /** Two loads of one shape under two sets of rules, stepped side by side: each round's prices of both. */
  const beside = (a: Record<string, unknown>, b: Record<string, unknown>, over: Partial<Load> = {}): [number[], number[], boolean][] => {
    const [x, y] = [a, b].map((levers) => {
      const w = world(levers);
      return { w, l: load(w, company(w, "broker", true), over) };
    }) as [{ w: World; l: Load }, { w: World; l: Load }];
    return Array.from({ length: ROUNDS }, () => {
      step(x.w, x.l);
      step(y.w, y.l);
      return [price(x.l), price(y.l), "tenderedAt" in x.l];
    });
  };

  it("minPassOn 0.9: a load whose ceiling is at least that part of what the shipper's own load has walks each round as with no test, and one posted right at the line too", () => {
    for (const over of [{}, { ceiling: 0.9 * 2.6 }]) {
      const rounds = beside(PASS_ON, WALK, over);
      for (const [on, without] of rounds) expect(on).toEqual(without);
      expect(rounds.at(-1)![0][0]).toBeCloseTo(3 * UP ** ROUNDS, 9);
    }
  });

  it("minPassOn 0.9: a load whose ceiling is under it is, round by round, as with the pay never raised", () => {
    for (const over of [{ ceiling: 0.899 * 2.6 }, { ceiling: 2.2 }, { ceiling: 1.8, bookNow: 1.8 }]) {
      for (const [on, never, raised] of beside(PASS_ON, NO_RAISE, over)) {
        expect(on).toEqual(never);
        expect(raised).toBe(false);
      }
    }
  });

  it("minPassOn 0.9 is judged each round on the ceiling as it stands, before that round's raise", () => {
    const line = 0.9 * 2.6 * UP * UP; // after two rounds
    for (const [ceiling, passes] of [[line - 0.001, false], [line + 0.001, true]] as const) {
      const w = world(PASS_ON);
      const l = load(w, company(w, "broker", true));
      step(w, l);
      step(w, l);
      expect(l.shipperRate).toBeCloseTo(3 * UP * UP, 9);
      l.ceiling = ceiling;
      const [pay, now] = [l.shipperRate, l.bookNow];
      expect(step(w, l)).toBe(true);
      expect(l.shipperRate).toBeCloseTo(passes ? pay * UP : pay, 9);
      expect(l.ceiling).toBeCloseTo(passes ? ceiling * UP : ceiling, 9);
      expect(l.bookNow).toBeCloseTo(Math.min(l.ceiling, Math.max(now, 2 + ((l.ceiling - 2) * 3) / ROUNDS)), 9);
      expect(l.bookNow).toBeGreaterThanOrEqual(now); // the ceiling was lowered, and Book now stands where it was or higher
      expect(tenderedRate(l)).toBe(3);
      l.ceiling = 0.9 * 2.6 * UP ** 3 + 0.001; // back over the line: the next round raises again
      const at = l.shipperRate;
      step(w, l);
      expect(l.shipperRate).toBeCloseTo(at * UP, 9);
    }
  });

  it("minPassOn 0, and absent, change nothing whatever overOwn is; over 0, overOwn's limit still holds", () => {
    for (const overOwn of [0, 1, null]) {
      for (const over of [{}, { ceiling: 1.8, bookNow: 1.8 }, { shipperRate: 2, ceiling: 1.9, bookNow: 1.5 }]) {
        const zero = beside({ "brokerage.tenderWalk": { enabled: true, overOwn, minPassOn: 0 } }, { "brokerage.tenderWalk": { enabled: true, overOwn } }, over);
        for (const [a, b] of zero) expect(a).toEqual(b);
      }
      for (const [a, b] of beside({ "brokerage.tenderWalk": { enabled: true, overOwn, minPassOn: 0.9 } }, { "brokerage.tenderWalk": { enabled: true, overOwn } })) expect(a).toEqual(b); // the plain load passes
    }
  });

  it("off, the pay stays where the brokerage posted it, and the load keeps no other rate", () => {
    const w = world();
    const l = load(w, company(w, "broker", true));
    for (let k = 0; k < ROUNDS; k++) expect(step(w, l)).toBe(false);
    expect(price(l)).toEqual([3, 2.7, 2]);
    expect("tenderedAt" in l).toBe(false);
  });

  it("a load a carrier passed to its brokerage, one a carrier re-posted, one out to the own carrier, a person's own freight and the game's brokers' loads are as they were", () => {
    for (const [name, over] of [["passed", { passedBy: 1 }], ["re-posted", { doubleBroker: { companyId: 1, upstreamRate: 2, pays: true } }], ["out to the own carrier", { tenderedTo: 1 }]] as const) {
      const w = world(WALK);
      const b = company(w, "broker", true);
      const l = load(w, b, over);
      for (let k = 0; k < ROUNDS; k++) expect([name, step(w, l)]).toEqual([name, false]);
      expect([name, ...price(l)]).toEqual([name, 3, 2.7, 2]);
    }
    const w = world(WALK);
    const mine = load(w, null, { shipperId: company(w, "carrier", true).id });
    expect(step(w, mine)).toBe(false);
    expect(price(mine)).toEqual([3, 2.7, 2]);
    const [on, off] = [WALK, {}].map((levers) => {
      const g = world(levers);
      const l = load(g, company(g, "broker", false));
      for (let k = 0; k < ROUNDS; k++) step(g, l);
      return [price(l), l.tenderedAt];
    });
    expect(on).toEqual(off);
  });

  it.each([["no limit", WALK], ["overOwn 1", TO_OWN], ["overOwn 0", NO_RAISE]])("%s: a load that falls off costs its part of what the shipper tendered it at, not of the raised pay, and fallOffFdNow says so", (name, levers) => {
    const w = world(levers);
    const b = company(w, "broker", true);
    const l = load(w, b);
    const said = fallOffFdNow(w, l);
    expect(said).toBeCloseTo(LIVE.brokerRisk.fallOffShare * 3 * l.miles, 9);
    for (let k = 0; k < ROUNDS; k++) step(w, l);
    expect(l.shipperRate > 3).toBe(name !== "overOwn 0");
    expect(fallOffFdNow(w, l)).toBe(said);
    const cash = w.ledger.balance(companyAccount(b.id));
    giveUp(w, l);
    expect(cash - w.ledger.balance(companyAccount(b.id))).toBeCloseTo(said, 1);
    expect(b.operating.costFd).toBeCloseTo(said, 9);
  });

  it.each([["no limit", WALK, 2, 3 * UP * UP], ["overOwn 1", TO_OWN, 3, 2.6 * UP ** 3], ["overOwn 0", NO_RAISE, 2, 3]])("%s: the brokerage is paid the raised rate on another carrier's haul, and what the shipper tendered the load at on its own carrier's", (_name, levers, steps, to) => {
    for (const own of [false, true]) {
      const w = world({ ...levers, "unlockLadder.enabled": false, "unlockLadder.beta.enabled": false, "brokerage.laneRateSkipsPlayerLoads": true });
      const c = company(w, "carrier", true);
      expect(applyAction(w, c.id, { type: "form_brokerage", name: "Brokerage", capitalFd: 110_000 })).toEqual({ ok: true });
      const b = partnerOf(w, c)!;
      const hauler = own ? c : company(w, "carrier", true);
      const l = load(w, b);
      for (let k = 0; k < steps; k++) step(w, l);
      openWindow(w, l, 0);
      const paid: number[] = [];
      const post = w.ledger.post.bind(w.ledger);
      w.ledger.post = (t, from, to, fd, ref, mode) => {
        if (from === companyAccount(b.id) && to === "sink:board_fee" && ref === `load:${l.id}`) paid.push(fd / (w.cfg.board.posterFeePct * (1 - stakeDiscount(w, b))) / l.miles);
        return post(t, from, to, fd, ref, mode);
      };
      const raised = l.shipperRate;
      expect(raised).toBeCloseTo(to, 9);
      l.bookNow = Math.max(l.bookNow, ownFloor(w, l));
      const now = l.bookNow;
      expect(bookLoad(w, hauler, vanOf(w, hauler), l, 0, true)).toBeNull();
      const before = b.operating.revenueFd;
      for (let h = 0; h < 6 * 24 && w.loads.has(l.id); h++) stepHour(w);
      expect(w.loads.has(l.id)).toBe(false);
      const rate = own ? 3 : raised;
      expect((b.operating.revenueFd - before) / l.miles).toBeCloseTo(rate, 6);
      expect(l.clearedRate).toBeCloseTo(own ? Math.min(now, 2.7) : now, 9); // its own carrier: no more than the ceiling posted against the tendered pay
      expect(paid.length).toBe(1);
      expect(paid[0]).toBeCloseTo(rate, 2);
    }
  });

  it.each([["no limit", WALK], ["overOwn 1", TO_OWN]])("%s, played for three weeks: every raise is a step of the walk or what the limit leaves of one, the margin holds, Book now never falls nor passes the ceiling, loads clear in the raised rounds, and the ledger sums to zero each day", (name, levers) => {
    const { w, b } = played(levers, { warm: 5 });
    const seen = new Map<number, { margin: number; at: number; now: number; steps: number }>();
    let [raised, clearedRaised] = [0, 0];
    w.listener = (e) => {
      const l = e.kind === "won" ? w.loads.get(e.loadId) : undefined;
      if (l?.brokerId === b.id && (l.urgentSteps ?? 0) > 0 && l.tenderedAt !== undefined) clearedRaised++;
    };
    for (let d = 0; d < 21; d++) {
      hours(w, 24, () => {
        for (const l of w.loads.values()) {
          if (l.brokerId !== b.id || l.status !== "open" || l.hold || l.passedBy !== undefined) continue;
          const was = seen.get(l.id);
          const steps = l.urgentSteps ?? 0;
          expect(l.bookNow).toBeLessThanOrEqual(l.ceiling + 1e-9);
          if (was) {
            expect(1 - l.ceiling / l.shipperRate).toBeCloseTo(was.margin, 9);
            if (name === "no limit") expect(l.shipperRate).toBeCloseTo(was.at * UP ** steps, 9);
            else {
              expect(l.shipperRate).toBeLessThanOrEqual(Math.max(was.at, l.spotShipperRate * UP ** steps) + 1e-9);
              expect(l.shipperRate).toBeGreaterThanOrEqual(was.at);
            }
            expect(l.bookNow).toBeGreaterThanOrEqual(was.now - 1e-9);
            if (steps > was.steps && l.shipperRate > was.at) raised++;
            [was.now, was.steps] = [l.bookNow, steps];
          } else seen.set(l.id, { margin: 1 - l.ceiling / l.shipperRate, at: tenderedRate(l), now: l.bookNow, steps });
        }
      });
      let sum = 0;
      for (const [, fd] of w.ledger.accounts()) sum += Math.round(fd * 100);
      expect(sum).toBe(0);
    }
    expect(raised).toBeGreaterThan(50);
    expect(clearedRaised).toBeGreaterThan(1);
  });
});

it.each([["no limit", WALK], ["overOwn 1", TO_OWN], ["minPassOn 0.9", PASS_ON]])("%s: one seed played twice is equal byte for byte each day, and a world saved in mid-week and restored plays on as the one never saved", (_name, levers) => {
  const [a, b] = [1, 2].map(() => played(levers, { warm: 5 }).w) as [World, World];
  let restored: World | null = null;
  let days = 0; // days the restored world was played on
  for (let d = 0; d < 11; d++) {
    hours(a, 24);
    hours(b, 24);
    const day = text(a);
    expect(text(b) === day).toBe(true);
    if (!restored && d >= 3 && [...a.loads.values()].some((l) => l.tenderedAt !== undefined && l.shipperRate > l.tenderedAt)) { // saved with a raised load in it
      const { w: r, extras } = decodeWorld(day, { cfg: a.cfg, net: a.net, feeds: a.feeds });
      restoreBotState(r, extras as BotState);
      restored = r;
    } else if (restored) {
      hours(restored, 24);
      expect(text(restored) === day).toBe(true);
      days++;
    }
  }
  expect(days).toBeGreaterThan(2);
});

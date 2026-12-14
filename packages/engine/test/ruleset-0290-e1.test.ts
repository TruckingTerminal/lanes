import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  applyAction,
  badInput,
  companyAccount,
  createWorld,
  decodeWorld,
  encodeWorld,
  formCompany,
  invalidOrders,
  knownOrders,
  stepHour,
  type Company,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { seatDriver } from "../src/world.js";

/**
 * The next ruleset's engine, part 1: an action's records are kept with their known fields only (board.knownFieldsOnly).
 * set_standing_orders stores each rule rebuilt from its checked fields (world.ts knownOrders); invalidOrders takes a
 * reposition target in exactly one form, its hub id a hub of the network, and a list holds at most one floor, home
 * region, home-time and contracts rule; stake_fd's roll is a boolean or left out (actions.ts badInput).
 */
const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);
const DAL = net.hubs.findIndex((h) => h.id === "DAL");

// The live levers (the switch on, the dispatcher's limits on), no breakdowns, the unlock ladder off.
const ON: EconomyConfig = {
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
};
const OFF = applyLevers(ON, { "board.knownFieldsOnly": false });

/** A person's carrier at Dallas with one owned van, its owner at the wheel. */
function carrier(w: World, name = "Mine"): { c: Company; truck: Truck } {
  const c = formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
  c.firstHandBidDay = 0;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  const truck = addTruck(w, c, "owned", "workhorse", "van");
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  truck.place = truck.targetPlace = PLACE_OF_HUB[DAL]!;
  truck.hub = truck.targetHub = DAL;
  return { c, truck };
}

const world = (cfg: EconomyConfig, seed = 11): World => createWorld({ cfg, net, feeds: neutralFeeds, seed });

/** Every object and array reachable from `v`. */
function objectsOf(v: unknown, out = new Set<object>()): Set<object> {
  if (!v || typeof v !== "object" || out.has(v)) return out;
  out.add(v);
  for (const x of Object.values(v)) objectsOf(x, out);
  return out;
}

// A list as a person's page sends it, and the same list with extra keys at the top of each rule and in nested records.
const CLEAN: StandingOrder[] = [
  { kind: "bid", maxDeadheadMi: 250, price: { mode: "clearsNear", pct: 0.05 } },
  { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 250 },
  { kind: "floor", breakEvenPlusPct: 0.1, cheapOut: true },
  { kind: "contracts", acceptOffers: false, spotAbovePct: null, maxDeadheadMi: 250 },
  { kind: "reposition", afterIdleRounds: 2, to: { openLoadsWithinMi: 400 } },
  { kind: "region", radiusMi: null },
  { kind: "homeTime", afterDays: 14, restDays: 5 },
];
const dirty = (): StandingOrder[] =>
  [
    { kind: "bid", maxDeadheadMi: 250, price: { mode: "clearsNear", pct: 0.05, junk: 1 }, junk: "x" },
    { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 250, junk: [1, 2] },
    { kind: "floor", breakEvenPlusPct: 0.1, cheapOut: true, junk: { deep: { deeper: 1 } } },
    { kind: "contracts", acceptOffers: false, spotAbovePct: null, maxDeadheadMi: 250, junk: null },
    { kind: "reposition", afterIdleRounds: 2, to: { openLoadsWithinMi: 400, junk: "y" }, junk: true },
    { kind: "region", radiusMi: null, junk: 0 },
    { kind: "homeTime", afterDays: 14, restDays: 5, junk: { a: [{ b: 1 }] } },
  ] as unknown as StandingOrder[];

describe("the switch", () => {
  it("is off in the base config and on in the live levers", () => {
    expect(economyConfig.board.knownFieldsOnly ?? false).toBe(false);
    expect(LIVE.board.knownFieldsOnly).toBe(true);
    expect(OFF.board.knownFieldsOnly).toBe(false);
  });
});

describe("set_standing_orders with the switch on", () => {
  it("stores each rule with its known fields only, sharing no object or array with the action", () => {
    const w = world(ON);
    const { c } = carrier(w);
    const sent = dirty();
    expect(applyAction(w, c.id, { type: "set_standing_orders", orders: sent })).toEqual({ ok: true });
    expect(c.orders).toEqual(CLEAN);
    expect(JSON.stringify(c.orders)).toBe(JSON.stringify(CLEAN));
    const theirs = objectsOf(sent);
    for (const o of objectsOf(c.orders)) expect(theirs.has(o)).toBe(false);
  });

  it("keeps a bid's lists and optional fields, as copies, and a floor's or broker's flag only as a boolean", () => {
    const bid = { kind: "bid", equipment: ["van", "reefer"], originHubs: ["DAL", "HOU"], minCeilingPerMile: 2, maxDeadheadMi: 150, price: { mode: "ceilingPct", pct: 0.9 } } as StandingOrder;
    const out = knownOrders([bid, { kind: "broker", marginPct: 0.1, maxOpenLoads: 40, ownFirst: true }, { kind: "broker", marginPct: 0.1, maxOpenLoads: 40 }, { kind: "floor", breakEvenPlusPct: 0, cheapOut: "yes" } as unknown as StandingOrder]);
    expect(out).toEqual([
      { kind: "bid", maxDeadheadMi: 150, price: { mode: "ceilingPct", pct: 0.9 }, equipment: ["van", "reefer"], originHubs: ["DAL", "HOU"], minCeilingPerMile: 2 },
      { kind: "broker", marginPct: 0.1, maxOpenLoads: 40, ownFirst: true },
      { kind: "broker", marginPct: 0.1, maxOpenLoads: 40 },
      { kind: "floor", breakEvenPlusPct: 0 },
    ]);
    const b = out[0] as Extract<StandingOrder, { kind: "bid" }>;
    expect(b.equipment).not.toBe((bid as typeof b).equipment);
    expect(b.originHubs).not.toBe((bid as typeof b).originHubs);
    expect(b.price).not.toBe((bid as typeof b).price);
    expect("ownFirst" in out[2]!).toBe(false);
    expect(knownOrders([{ kind: "reposition", afterIdleRounds: 1, to: "nearestStarterHub" }, { kind: "reposition", afterIdleRounds: 3, to: { hubId: "HOU", junk: 1 } as unknown as { hubId: string } }])).toEqual([
      { kind: "reposition", afterIdleRounds: 1, to: "nearestStarterHub" },
      { kind: "reposition", afterIdleRounds: 3, to: { hubId: "HOU" } },
    ]);
  });

  it("a world sent the rules with extra keys goes through the checkpoint writer and reader and steps as one sent the clean rules", () => {
    const a = world(ON, 23);
    const b = world(ON, 23);
    applyAction(a, carrier(a).c.id, { type: "set_standing_orders", orders: dirty() });
    applyAction(b, carrier(b).c.id, { type: "set_standing_orders", orders: structuredClone(CLEAN) });
    expect(encodeWorld(a)).toBe(encodeWorld(b));
    const r = decodeWorld(encodeWorld(a), { cfg: a.cfg, net: a.net, feeds: a.feeds }).w;
    expect(JSON.stringify(r.companies[0]!.orders)).toBe(JSON.stringify(CLEAN));
    for (let h = 0; h < 48; h++) {
      stepHour(r);
      stepHour(b);
    }
    expect(r.t).toBe(b.t);
    expect(encodeWorld(r)).toBe(encodeWorld(b));
  });
});

describe("invalidOrders with the switch on", () => {
  const repo = (to: unknown): StandingOrder[] => [{ kind: "reposition", afterIdleRounds: 2, to } as StandingOrder];

  it("takes a reposition target in exactly one of its forms, each with its own type check", () => {
    expect(invalidOrders(ON, repo({ hubId: "HOU", openLoadsWithinMi: "far" }), net.hubs)).toBe("bad destination");
    expect(invalidOrders(ON, repo({ hubId: "HOU", openLoadsWithinMi: 400 }), net.hubs)).toBe("bad destination");
    expect(invalidOrders(ON, repo({}), net.hubs)).toBe("bad destination");
    expect(invalidOrders(ON, repo({ hubId: 7 }), net.hubs)).toBe("bad destination");
    expect(invalidOrders(ON, repo({ openLoadsWithinMi: -1 }), net.hubs)).toBe("bad destination");
    expect(invalidOrders(ON, repo({ openLoadsWithinMi: 6_000 }), net.hubs)).toBe("bad destination");
    expect(invalidOrders(ON, repo(["nearestStarterHub"]), net.hubs)).toBe("bad destination");
    expect(invalidOrders(ON, repo("nearestHub"), net.hubs)).toBe("bad destination");
    // The accepted forms.
    expect(invalidOrders(ON, repo("nearestStarterHub"), net.hubs)).toBeNull();
    expect(invalidOrders(ON, repo({ openLoadsWithinMi: 0 }), net.hubs)).toBeNull();
    expect(invalidOrders(ON, repo({ openLoadsWithinMi: 5_000 }), net.hubs)).toBeNull();
    expect(invalidOrders(ON, repo({ hubId: "HOU" }), net.hubs)).toBeNull();
    expect(invalidOrders(ON, repo({ openLoadsWithinMi: 400, junk: 1 }), net.hubs)).toBeNull();
  });

  it("takes a hub id only for a hub of the network, through the action too", () => {
    expect(invalidOrders(ON, repo({ hubId: "NOWHERE" }), net.hubs)).toBe("unknown destination hub");
    const w = world(ON);
    const { c } = carrier(w);
    expect(applyAction(w, c.id, { type: "set_standing_orders", orders: repo({ hubId: "NOWHERE" }) })).toEqual({ ok: false, reason: "unknown destination hub" });
    expect(c.orders).toEqual([]);
    expect(applyAction(w, c.id, { type: "set_standing_orders", orders: repo({ hubId: "HOU" }) })).toEqual({ ok: true });
    expect(c.orders).toEqual(repo({ hubId: "HOU" }));
  });

  it("refuses a second floor, home region, home-time or contracts rule, naming it", () => {
    const floor: StandingOrder = { kind: "floor", breakEvenPlusPct: 0.1 };
    const region: StandingOrder = { kind: "region", radiusMi: 500 };
    const home: StandingOrder = { kind: "homeTime", afterDays: 14, restDays: 5 };
    const contracts: StandingOrder = { kind: "contracts", acceptOffers: true, spotAbovePct: null, maxDeadheadMi: 150 };
    expect(invalidOrders(ON, [floor, home, { ...floor, breakEvenPlusPct: 0 }], net.hubs)).toBe("only one floor order is allowed");
    expect(invalidOrders(ON, [region, floor, region], net.hubs)).toBe("only one home region order is allowed");
    expect(invalidOrders(ON, [home, home], net.hubs)).toBe("only one home-time order is allowed");
    expect(invalidOrders(ON, [contracts, floor, contracts], net.hubs)).toBe("only one contracts order is allowed");
    // One of each, and two of the kinds a list may repeat (bots send two reposition rules), still pass.
    const bid: StandingOrder = { kind: "bid", maxDeadheadMi: 150, price: { mode: "breakEvenPlus", pct: 0.2 } };
    expect(invalidOrders(ON, [bid, floor, region, home, contracts, repo({ openLoadsWithinMi: 400 })[0]!, repo({ openLoadsWithinMi: 900 })[0]!], net.hubs)).toBeNull();
    const w = world(ON);
    const { c } = carrier(w);
    expect(applyAction(w, c.id, { type: "set_standing_orders", orders: [home, home] })).toEqual({ ok: false, reason: "only one home-time order is allowed" });
    expect(c.orders).toEqual([]);
  });
});

describe("the rule shapes the page sends pass and are stored as sent", () => {
  const bid = (mi: number, mode: "clearsNear" | "breakEvenPlus", pct: number): StandingOrder => ({ kind: "bid", maxDeadheadMi: mi, price: { mode, pct } });
  // apps/web/src/game.ts DEFAULT_ORDERS (a join's list) and PLAYER_DISPATCHER_ORDERS (the switch's first rules).
  const DEFAULT: StandingOrder[] = [
    bid(150, "breakEvenPlus", 0.25),
    { kind: "floor", breakEvenPlusPct: 0.05 },
    { kind: "reposition", afterIdleRounds: 2, to: { openLoadsWithinMi: 400 } },
    { kind: "bookNow", breakEvenPlusPct: 0.2, maxDeadheadMi: 150 },
    { kind: "homeTime", afterDays: 21, restDays: 5 },
    { kind: "contracts", acceptOffers: true, spotAbovePct: null, maxDeadheadMi: 150 },
  ];
  const FIRST: StandingOrder[] = [bid(150, "clearsNear", 0), { kind: "floor", breakEvenPlusPct: 0 }, { kind: "contracts", acceptOffers: false, spotAbovePct: null, maxDeadheadMi: 150 }];
  const carrierLists: [string, StandingOrder[]][] = [
    ["a join's orders (game.ts DEFAULT_ORDERS)", DEFAULT],
    ["the first rules (game.ts PLAYER_DISPATCHER_ORDERS)", FIRST],
    // limitsui.ts switchOnOrders: Book now first, the floor with its tick, the empty run, the region, the kept home rule.
    [
      "the switch-on sheet (limitsui.ts switchOnOrders)",
      [bid(300, "clearsNear", 0), { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 300 }, { kind: "floor", breakEvenPlusPct: 0.1, cheapOut: false }, { kind: "contracts", acceptOffers: false, spotAbovePct: null, maxDeadheadMi: 300 }, { kind: "reposition", afterIdleRounds: 2, to: { openLoadsWithinMi: 600 } }, { kind: "region", radiusMi: null }, { kind: "homeTime", afterDays: 21, restDays: 5 }],
    ],
    ["the switch-on sheet with a region in miles", [...FIRST, { kind: "region", radiusMi: 700 }]],
    // dispatcherform.ts ordersFrom, with the limits and without.
    [
      "the form's Save with the limits (dispatcherform.ts ordersFrom)",
      [bid(1_000, "clearsNear", 0.1), { kind: "floor", breakEvenPlusPct: 5, cheapOut: true }, { kind: "reposition", afterIdleRounds: 1, to: { openLoadsWithinMi: 1_000 } }, { kind: "bookNow", breakEvenPlusPct: 5, maxDeadheadMi: 1_000 }, { kind: "contracts", acceptOffers: true, spotAbovePct: 0.25, maxDeadheadMi: 1_000 }, { kind: "homeTime", afterDays: 365, restDays: 5 }, { kind: "region", radiusMi: 0 }],
    ],
    [
      "the form's Save without the limits",
      [bid(0, "breakEvenPlus", 0), { kind: "floor", breakEvenPlusPct: 0 }, { kind: "reposition", afterIdleRounds: 1, to: { openLoadsWithinMi: 400 } }, { kind: "contracts", acceptOffers: false, spotAbovePct: 0.1, maxDeadheadMi: 0 }, { kind: "homeTime", afterDays: 1, restDays: 5 }],
    ],
    ["the switch off (ui/panels/Dispatcher.tsx flip)", [{ kind: "homeTime", afterDays: 21, restDays: 5 }, { kind: "region", radiusMi: 500 }]],
    // sitsui.ts: the sat card's floor at break-even, its cheap way out ticked, its wider region.
    ["the sat card's ways out (sitsui.ts withOrder)", [bid(250, "clearsNear", 0), { kind: "floor", breakEvenPlusPct: 0, cheapOut: true }, { kind: "region", radiusMi: 1_200 }, { kind: "homeTime", afterDays: 21, restDays: 5 }]],
    // ui/OrderOffers.tsx: a further order taken from DEFAULT_ORDERS, contracts with their offers.
    ["an offered order (ui/OrderOffers.tsx)", [...FIRST.filter((o) => o.kind !== "contracts"), { kind: "reposition", afterIdleRounds: 2, to: { openLoadsWithinMi: 400 } }, { kind: "bookNow", breakEvenPlusPct: 0.2, maxDeadheadMi: 150 }, { kind: "contracts", acceptOffers: true, spotAbovePct: null, maxDeadheadMi: 150 }]],
    ["no orders", []],
  ];
  // ui/panels/Brokerage.tsx: the brokerage's order, with and without its own carrier first.
  const brokerLists: [string, StandingOrder[]][] = [
    ["the brokerage's order", [{ kind: "broker", marginPct: 0.08, maxOpenLoads: 25 }]],
    ["the brokerage's order, own carrier first", [{ kind: "broker", marginPct: 0.08, maxOpenLoads: 25, ownFirst: true }]],
  ];

  it.each(carrierLists)("%s", (_, list) => {
    expect(invalidOrders(ON, list, net.hubs)).toBeNull();
    const w = world(ON);
    const { c } = carrier(w);
    const sent = structuredClone(list);
    expect(applyAction(w, c.id, { type: "set_standing_orders", orders: sent })).toEqual({ ok: true });
    expect(JSON.stringify(c.orders)).toBe(JSON.stringify(list));
  });

  it.each(brokerLists)("%s", (_, list) => {
    expect(invalidOrders(ON, list, net.hubs)).toBeNull();
    const w = world(ON);
    const b = formCompany(w, { name: "Desk", role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
    expect(applyAction(w, b.id, { type: "set_standing_orders", orders: structuredClone(list) })).toEqual({ ok: true });
    expect(JSON.stringify(b.orders)).toBe(JSON.stringify(list));
  });
});

describe("other records from an action", () => {
  it("stake_fd's roll is a boolean or left out with the switch on; off, unchecked as before", () => {
    const stake = (roll: unknown) => ({ type: "stake_fd", fd: 100, months: 3, roll }) as never;
    expect(badInput(ON, stake({ junk: 1 }))).toBe("bad stake");
    expect(badInput(ON, stake([true]))).toBe("bad stake");
    expect(badInput(ON, stake("yes"))).toBe("bad stake");
    expect(badInput(ON, stake(true))).toBeNull();
    expect(badInput(ON, stake(false))).toBeNull();
    expect(badInput(ON, stake(undefined))).toBeNull();
    expect(badInput(OFF, stake({ junk: 1 }))).toBeNull();
  });
});

describe("with the switch off, as before", () => {
  it("stores the list as sent, its extra keys kept, and takes what the switch refuses", () => {
    const w = world(OFF);
    const { c } = carrier(w);
    const sent = dirty();
    expect(applyAction(w, c.id, { type: "set_standing_orders", orders: sent })).toEqual({ ok: true });
    expect(c.orders).toBe(sent);
    expect((c.orders[0] as unknown as { junk: string }).junk).toBe("x");
    const repo = (to: unknown): StandingOrder[] => [{ kind: "reposition", afterIdleRounds: 2, to } as StandingOrder];
    expect(invalidOrders(OFF, repo({ hubId: "HOU", openLoadsWithinMi: "far" }), net.hubs)).toBeNull();
    expect(invalidOrders(OFF, repo({ hubId: "NOWHERE" }), net.hubs)).toBeNull();
    expect(invalidOrders(OFF, repo({ openLoadsWithinMi: 400, hubId: 7 }), net.hubs)).toBeNull();
    expect(invalidOrders(OFF, repo({ hubId: "HOU", openLoadsWithinMi: 400 }))).toBeNull();
    const floor: StandingOrder = { kind: "floor", breakEvenPlusPct: 0.1 };
    const home: StandingOrder = { kind: "homeTime", afterDays: 14, restDays: 5 };
    expect(invalidOrders(OFF, [floor, floor, home, home, { kind: "region", radiusMi: 1 }, { kind: "region", radiusMi: 2 }], net.hubs)).toBeNull();
    // What the switch does not touch reads the same either way.
    expect(invalidOrders(OFF, repo({}), net.hubs)).toBe("bad destination");
    expect(invalidOrders(ON, [{ kind: "bid", maxDeadheadMi: 3_000, price: { mode: "breakEvenPlus", pct: 0 } }], net.hubs)).toBe("bad max empty miles");
  });
});

describe("the bots' world does not move", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
  function botsWorld(cfg: EconomyConfig): string {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_214 });
    populate(w, { freeOwnerOperators: 16, fleets: 3, brokers: 3 });
    for (let h = 0; h < 10 * 24; h++) stepHour(w, ruleBotHook);
    const books = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating, c.orders]);
    return sha(JSON.stringify({ t: w.t, next: w.nextLoadId, books, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, staff: w.staff, rng: w.rng }));
  }

  it("a bots-only world on the live levers steps ten days the same with the switch on and off", () => {
    expect(botsWorld(LIVE)).toBe(botsWorld(applyLevers(LIVE, { "board.knownFieldsOnly": false })));
  }, 300_000);
});

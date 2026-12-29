import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import { EVERY_CITY_OPEN, liveWith, MAP_OPENS } from "./freight-ways.js";
import { liveBefore20261225 } from "./live-before-2026-12-25.js";
import { aiBroker, applyAction, brokerKey, brokerUncovered, companyAccount, createWorld, dayOf, factoringLog, formCompany, giveUp, isRoundBoundary, partnerOf, stepHour, uncoveredHubsFor, type Company, type Load, type World } from "@lanes/engine";

/**
 * windows.coverEveryBroker (Jeff, 2026-12-06; ruleset 0.26.0): at a hub whose AI brokers lose brokerMaxLostShare of what
 * they take, a shipper's tender is offered to no broker, a person's brokerage included; the tally stays the AI brokers'.
 * Off, only the AI brokers are held, as before.
 */
const LIVE = liveWith(MAP_OPENS);
/** Every city open, no city with a floor of its own (all the freight is what its trucks call for) and all of that offered to brokers first. */
const CALLED = applyLevers(liveWith(EVERY_CITY_OPEN), { "freight.localFreight.floorLoadsDay": 0, "freight.npcBrokerOnlyShare": 1 });
const BOTH = [["the map opens city by city", LIVE], ["every city open", CALLED]] as const;
const net = buildNetwork(hubs, LIVE);
const noLadder = (c: EconomyConfig): EconomyConfig => ({ ...c, unlockLadder: { ...c.unlockLadder, enabled: false, beta: { ...c.unlockLadder.beta, enabled: false } } });
/** Windows on with players' brokerages (the bond, the factoring contract), as windows-batch7.test.ts runs them. */
const cfgWith = (every: boolean, base: EconomyConfig = LIVE): EconomyConfig => {
  const on = noLadder({ ...base, windows: { ...base.windows, enabled: true, coverEveryBroker: every } });
  return {
    ...on,
    brokerage: { ...on.brokerage, enabled: true },
    token: { ...on.token, staking: { ...on.token.staking, enabled: true }, payment: { ...on.token.payment, enabled: true, factoring: { ...on.token.payment.factoring, contract: { ...on.token.payment.factoring.contract, enabled: true } } } },
  };
};

const toNextRound = (w: World) => {
  do stepHour(w, ruleBotHook);
  while (!isRoundBoundary(w.t, w.cfg));
};
/** The NPC shippers' loads the next round posts (not a facility's). */
function nextRound(w: World): Load[] {
  const before = new Set(w.loads.keys());
  toNextRound(w);
  return [...w.loads.values()].filter((l) => !before.has(l.id) && l.shipperId === null && l.facilityId === null);
}
const sumOver = (w: World, kind: "taken" | "lost") =>
  Object.entries(w.winTally ?? {})
    .filter(([k]) => k.startsWith("b:"))
    .reduce((s, [, list]) => s + list.reduce((t, e) => t + e[kind], 0), 0);

/** A world a day in with a person's brokerage at a cheap margin, so it wins most tenders, one round on. */
function withBrokerage(every: boolean, seed: number, base: EconomyConfig = LIVE): { w: World; b: Company } {
  const w = createWorld({ cfg: cfgWith(every, base), net: base === LIVE ? net : buildNetwork(hubs, base), feeds: neutralFeeds, seed });
  populate(w, { freeOwnerOperators: 10, fleets: 2, brokers: 6 });
  for (let h = 0; h < 24; h++) stepHour(w, ruleBotHook); // a day of the AI brokers' freight first
  const c = formCompany(w, { name: "Owner Freight", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false });
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 500_000, "test");
  const capital = w.cfg.token.staking.roles.broker + w.cfg.permits.brokerLicenseRenewalFd + 50_000;
  expect(applyAction(w, c.id, { type: "form_brokerage", name: "Owner Brokerage", capitalFd: capital })).toEqual({ ok: true });
  const b = partnerOf(w, c)!;
  // A few tenders in its first round, then room for many, so the bond's cap never decides a tender below.
  b.orders = [{ kind: "broker", marginPct: 0.01, maxOpenLoads: 3 }];
  toNextRound(w);
  b.orders = [{ kind: "broker", marginPct: 0.01, maxOpenLoads: 200 }];
  return { w, b };
}
/** Every hub's AI brokers lost half of what they took today. */
function closeEveryHub(w: World): void {
  const day = dayOf(w.t, w.cfg);
  for (let hub = 0; hub < w.net.hubs.length; hub++) (w.winTally ??= {})[brokerKey(hub)] = [{ day, taken: 100, lost: 50 }];
}

function digest(cfg: EconomyConfig): string {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_206 });
  populate(w, { freeOwnerOperators: 40, fleets: 8, brokers: 6 });
  for (let h = 0; h < 10 * 24; h++) stepHour(w, ruleBotHook);
  const s = JSON.stringify({ t: w.t, next: w.nextLoadId, supply: w.ledger.supply(), books: w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating]), days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, tally: w.winTally });
  return createHash("sha256").update(s).digest("hex").slice(0, 16);
}

describe("the cover rule holds every broker (windows.coverEveryBroker)", () => {
  it("is on in the live levers and off in the base config", () => {
    expect(LIVE.windows.coverEveryBroker).toBe(true);
    expect(economyConfig.windows.coverEveryBroker).toBe(false);
  });

  it.each(BOTH)("on, %s: at an uncovered hub no broker is offered a shipper's tender, a person's brokerage included, and the load stays on the board", (_, base) => {
    const { w, b } = withBrokerage(true, 9, base);
    // Covered, the person's brokerage wins tenders.
    const mine = [...w.loads.values()].filter((l) => l.brokerId === b.id);
    expect(mine.length).toBeGreaterThan(0);
    closeEveryHub(w);
    expect(brokerUncovered(w, b.id, 0)).toBe(true);
    expect(uncoveredHubsFor(w, b.id).map((x) => x.hub)).toEqual(w.net.hubs.map((_, i) => i));
    expect(uncoveredHubsFor(w, b.id)[0]).toEqual({ hub: 0, taken: 100, lost: 50 });
    const log = factoringLog(w);
    const uncovered = log.tendersUncovered ?? 0;
    const toBoard = log.tendersToBoard;
    const capped = log.tendersCapped;
    const fresh = nextRound(w);
    expect(fresh.length).toBeGreaterThan(0);
    expect(fresh.filter((l) => l.brokerId !== null)).toEqual([]);
    expect(fresh.filter((l) => l.hold !== undefined)).toEqual([]);
    expect(log.tendersUncovered ?? 0).toBeGreaterThan(uncovered);
    expect(log.tendersToBoard).toBeGreaterThan(toBoard);
    expect(log.tendersCapped).toBe(capped); // passed up for the hub, never reaching the bond's cap
    // What the brokerage already held when its hubs closed stays its own.
    for (const l of mine) expect(l.brokerId).toBe(b.id);
    w.ledger.assertBalanced();
  }, 120_000);

  it.each(BOTH)("off, %s: a person's brokerage still takes tenders at an uncovered hub, the AI brokers held, as before", (_, base) => {
    const { w, b } = withBrokerage(false, 9, base);
    closeEveryHub(w);
    expect(brokerUncovered(w, b.id, 0)).toBe(false);
    expect(uncoveredHubsFor(w, b.id)).toEqual([]);
    const ai = w.companies.find((c) => c.role === "broker" && aiBroker(w, c.id))!;
    expect(brokerUncovered(w, ai.id, 0)).toBe(true);
    expect(uncoveredHubsFor(w, ai.id).length).toBe(w.net.hubs.length);
    const fresh = nextRound(w);
    const brokered = fresh.filter((l) => l.brokerId !== null);
    expect(brokered.length).toBeGreaterThan(0);
    expect(brokered.every((l) => l.brokerId === b.id)).toBe(true);
    w.ledger.assertBalanced();
  }, 120_000);

  it("off: the ten-day world is byte-identical with the key absent", () => {
    const off: EconomyConfig = { ...LIVE, windows: { ...LIVE.windows, coverEveryBroker: false } };
    const { coverEveryBroker: _x, ...windows } = off.windows;
    expect(digest({ ...off, windows } as unknown as EconomyConfig)).toBe(digest(off));
  }, 240_000);

  it("the tally stays the AI brokers': a person's brokerage reads it and never feeds it", () => {
    // The live set as it ran before 2026-12-25, whose freight gives the brokerage a tender this round (live-before-2026-12-25.ts).
    const { w, b } = withBrokerage(true, 11, liveBefore20261225());
    // Only the person's brokerage takes tenders this round.
    for (const c of w.companies) if (c.role === "broker" && c.id !== b.id) c.orders = [];
    const takenBefore = sumOver(w, "taken");
    const fresh = nextRound(w);
    expect(fresh.filter((l) => l.brokerId === b.id).length).toBeGreaterThan(0);
    expect(sumOver(w, "taken")).toBe(takenBefore);
    // Lost at its pickup's close: the brokerage's load leaves the tally alone, an AI broker's counts.
    const mine = fresh.find((l) => l.brokerId === b.id && l.status === "open" && !l.booked)!;
    expect(mine).toBeDefined();
    const lostBefore = sumOver(w, "lost");
    mine.latestPickupT = w.t;
    giveUp(w, mine);
    expect(sumOver(w, "lost")).toBe(lostBefore);
    // An AI broker's load from before the round, open and unbooked.
    const aiLoad = [...w.loads.values()].find((l) => l.status === "open" && !l.booked && l.brokerId !== null && aiBroker(w, l.brokerId));
    expect(aiLoad).toBeDefined();
    aiLoad!.latestPickupT = w.t;
    giveUp(w, aiLoad!);
    expect(sumOver(w, "lost")).toBe(lostBefore + 1);
    w.ledger.assertBalanced();
  }, 120_000);
});

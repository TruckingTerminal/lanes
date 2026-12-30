import { describe, expect, it } from "vitest";
import { applyLevers, withLiveLevers } from "@lanes/config";
import { populate, ruleBotHook } from "@lanes/agents";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import {
  applyAction, bidsFromStandingOrders, clearsAt, companyAccount, createWorld, dayOf, expireTenders, feeCeased, formCompany, indexOpenLoads, openWindow, ownBand, ownFloor, ownLoadBlock, ownMost, partnerOf, runBoardRound,
  startLiquidation, stepHour, tenderedRate, type Load, type World,
} from "../src/index.js";
import { EVERY_CITY_OPEN } from "./freight-ways.js";
import { load, must, pair, price, ROUNDS, step, steps, UP, vanOf, walk } from "./tender-walk-world.js";

/**
 * brokerage.tenderWalk between a person's two companies (windows.ts walkTender, contracts.ts rejectTender, brokerage.ts
 * ownMost and clearsAt), and for a brokerage that is stopped for a fee or being wound up.
 */
const FORMS = [["no limit", walk({ overOwn: null })], ["no limit, minPassOn 0.85", walk({ overOwn: null, minPassOn: 0.85 })], ["overOwn 1", walk({ overOwn: 1 })], ["overOwn 0", walk({ overOwn: 0 })]] as const;
/** A floor for the own carrier low enough that no price here is under it. */
const NO_FLOOR = { "brokerage.ownCarrierFloor": false };

describe("a tender the own carrier turns down", () => {
  it.each(FORMS)("%s: the load is back on the board at the rate offered and the pay the shipper tendered it at, however many rounds had raised it", (_name, levers) => {
    for (const raises of [0, 1, 2, ROUNDS]) {
      for (const at of [0, 1]) {
        for (const lapse of [false, true]) {
          const { w, c, b } = pair(levers);
          const l = load(w, b);
          steps(w, l, raises);
          const [pay, ceiling, now] = price(l);
          const rate = ownBand(w, l)[at as 0 | 1];
          must(applyAction(w, b.id, { type: "tender_own", loadId: l.id, rate }));
          expect(step(w, l)).toBe(false); // out to the own carrier: it doesn't walk
          expect(price(l)).toEqual([pay, ceiling, now]);
          if (lapse) {
            w.t = l.tenderUntil;
            expireTenders(w);
          } else must(applyAction(w, c.id, { type: "decline_tender", loadId: l.id }));
          expect(price(l)).toEqual([3, rate, Math.min(now, rate)]);
          expect(l.shipperRate).toBeCloseTo(Math.max(3, pay * Math.min(1, rate / ceiling)), 9); // as the pay lowered with the ceiling would be
          expect(1 - l.ceiling / l.shipperRate).toBeGreaterThanOrEqual(0.1 - 1e-9); // no less than the margin it posted at
          expect([l.tenderedTo, l.ownTenderLapsed, tenderedRate(l)]).toEqual([0, rate, 3]);
        }
      }
    }
  });

  it("its rounds left raise it from there, and it may be offered and turned down again", () => {
    const { w, c, b } = pair(walk({ overOwn: null }));
    const l = load(w, b);
    steps(w, l, 2);
    for (const [k, rate] of [[3, 2.5], [4, 2.4]] as const) {
      must(applyAction(w, b.id, { type: "tender_own", loadId: l.id, rate }));
      must(applyAction(w, c.id, { type: "decline_tender", loadId: l.id }));
      expect(price(l).slice(0, 2)).toEqual([3, rate]);
      expect(step(w, l)).toBe(true);
      expect(l.shipperRate).toBeCloseTo(3 * UP, 9);
      expect(l.ceiling).toBeCloseTo(rate * UP, 9);
      expect(l.urgentSteps).toBe(k);
    }
    expect(step(w, l)).toBe(false);
  });

  it("Book now falls with the ceiling when the tender comes back, and at no round after", () => {
    for (const [, levers] of FORMS) {
      const { w, c, b } = pair(levers);
      const l = load(w, b);
      steps(w, l, 2);
      const rate = Math.max(ownBand(w, l)[0], 2.3);
      must(applyAction(w, b.id, { type: "tender_own", loadId: l.id, rate }));
      must(applyAction(w, c.id, { type: "decline_tender", loadId: l.id }));
      for (let k = 2; k < ROUNDS; k++) {
        const was = l.bookNow;
        expect(step(w, l)).toBe(true);
        expect(l.bookNow).toBeGreaterThanOrEqual(was);
        expect(l.bookNow).toBeLessThanOrEqual(l.ceiling);
      }
      expect(l.bookNow).toBeCloseTo(l.ceiling, 9);
    }
  });

  it("with the switch off it comes back as it did: at the rate offered, the shipper's pay as it was", () => {
    const { w, c, b } = pair();
    const l = load(w, b);
    steps(w, l, ROUNDS);
    const rate = ownBand(w, l)[0];
    must(applyAction(w, b.id, { type: "tender_own", loadId: l.id, rate }));
    must(applyAction(w, c.id, { type: "decline_tender", loadId: l.id }));
    expect(price(l)).toEqual([3, rate, Math.min(2, rate)]);
    expect("tenderedAt" in l).toBe(false);
  });
});

describe("the own carrier on a raised load", () => {
  it.each([[0.1], [0.32]])("at a margin of %d, booked at Book now after any round, it clears at no more than the ceiling posted against the tendered pay, and another person's carrier at Book now", (margin) => {
    for (const [, levers] of FORMS) {
      for (let raises = 0; raises <= ROUNDS; raises++) {
        for (const own of [true, false]) {
          const { w, c, b, other } = pair({ ...levers, ...NO_FLOOR, "brokerage.playerCarrierFloor": false });
          const l = load(w, b, { ceiling: 3 * (1 - margin) });
          openWindow(w, l, 1);
          steps(w, l, raises);
          const now = l.bookNow;
          const hauler = own ? c : other;
          must(applyAction(w, hauler.id, { type: "book_load", loadId: l.id, truckId: vanOf(w, hauler).id }));
          expect(l.clearedRate).toBeCloseTo(own ? Math.min(now, 3 * (1 - margin)) : now, 9);
          if (own) expect(l.clearedRate).toBeLessThanOrEqual(3 * (1 - margin) + 1e-9);
        }
      }
    }
  });

  it("its brokerage is billed for at least what it pays, whatever the rounds raised", () => {
    for (const raises of [0, 2, ROUNDS]) {
      const { w, c, b } = pair({ ...walk({ overOwn: null }), ...NO_FLOOR });
      const l = load(w, b);
      openWindow(w, l, 1);
      steps(w, l, raises);
      must(applyAction(w, c.id, { type: "book_load", loadId: l.id, truckId: vanOf(w, c).id }));
      const [paid, got, cost] = [l.clearedRate, b.operating.revenueFd, b.operating.costFd];
      for (let h = 0; h < 6 * 24 && w.loads.has(l.id); h++) stepHour(w);
      expect(w.loads.has(l.id)).toBe(false);
      expect((b.operating.revenueFd - got) / l.miles).toBeCloseTo(3, 9);
      expect((b.operating.costFd - cost) / l.miles).toBeCloseTo(paid + 3 * w.cfg.board.posterFeePct, 9);
      expect(paid).toBeLessThanOrEqual(2.7 + 1e-9);
    }
  });

  it("a hand bid is taken up to that ceiling and clears at the bid; over it, it is refused with the figure", () => {
    const { w, c, b, other } = pair({ ...walk({ overOwn: null }), ...NO_FLOOR });
    const l = load(w, b);
    steps(w, l, ROUNDS);
    expect(l.ceiling).toBeGreaterThan(3.9);
    const bid = (rate: number) => applyAction(w, c.id, { type: "place_bid", truckId: vanOf(w, c).id, loadId: l.id, rate });
    expect(bid(2.71)).toEqual({ ok: false, reason: "your own brokerage's load pays you at most 2.70/mi" });
    expect(applyAction(w, other.id, { type: "place_bid", truckId: vanOf(w, other).id, loadId: l.id, rate: 3.9 })).toEqual({ ok: true });
    must(applyAction(w, other.id, { type: "cancel_bid", truckId: vanOf(w, other).id }));
    must(bid(2.69));
    runBoardRound(w);
    expect([l.carrierId, l.clearedRate]).toEqual([c.id, 2.69]);
  });

  it("a tender to it is within that ceiling too, and pays what was offered", () => {
    const { w, c, b } = pair(walk({ overOwn: null }));
    const l = load(w, b);
    const [, top] = ownBand(w, l);
    steps(w, l, ROUNDS);
    const [lo, hi] = ownBand(w, l);
    expect(ownMost(l)).toBeCloseTo(2.7, 9);
    expect(hi).toBeCloseTo(Math.min(top, 2.7), 9);
    expect(applyAction(w, b.id, { type: "tender_own", loadId: l.id, rate: hi + 0.01 })).toEqual({ ok: false, reason: "the pay is outside the lane's band" });
    must(applyAction(w, b.id, { type: "tender_own", loadId: l.id, rate: (lo + hi) / 2 }));
    must(applyAction(w, c.id, { type: "accept_tender", loadId: l.id, truckId: vanOf(w, c).id }));
    expect(l.clearedRate).toBe((lo + hi) / 2);
  });

  it("a load whose ceiling posted against the tendered pay is under the lane's floor isn't its to take, at any raise", () => {
    const { w, c, b } = pair(walk({ overOwn: null }));
    const l = load(w, b, { bookNow: 1 });
    l.ceiling = ownFloor(w, l) * 0.99;
    const floor = ownFloor(w, l);
    steps(w, l, ROUNDS);
    expect(l.bookNow).toBeGreaterThan(floor);
    const reason = `your own brokerage's load has to pay you at least the lane's floor of ${floor.toFixed(2)}/mi`;
    for (const rate of [l.bookNow, ownMost(l), floor]) expect(ownLoadBlock(w, c, l, rate)).toBe(reason);
    expect(applyAction(w, c.id, { type: "book_load", loadId: l.id, truckId: vanOf(w, c).id })).toEqual({ ok: false, reason });
    expect(l.status).toBe("open");
  });

  it("its dispatcher asks no more than that ceiling, and passes the load over where that is under its floor", () => {
    const got = [0, 2].map((cost) => {
      const { w, c, b } = pair({ ...walk({ overOwn: null }), ...NO_FLOOR });
      const l = load(w, b, { shipperRate: 4, ceiling: 3.6 });
      c.firstHandBidDay = 0; // its owner has bid by hand once
      steps(w, l, ROUNDS);
      must(applyAction(w, c.id, { type: "set_standing_orders", orders: [{ kind: "floor", breakEvenPlusPct: cost }, { kind: "bid", maxDeadheadMi: 250, price: { mode: "ceilingPct", pct: 1 } }] }));
      return bidsFromStandingOrders(w, c, indexOpenLoads(w)).filter((x) => x.loadId === l.id).map((x) => x.rate);
    });
    expect(got[0]!.length).toBe(1);
    expect(got[0]![0]).toBeCloseTo(3.6, 9); // the raised ceiling is 5.27
    expect(got[1]).toEqual([]);
  });

  it("clearsAt leaves alone a load never raised, one a carrier re-posted and every other carrier's price", () => {
    const { w, c, b, other } = pair(walk({ overOwn: null }));
    const l = load(w, b);
    expect(clearsAt(w, l, c.id, 9)).toBe(9);
    steps(w, l, 2);
    expect(clearsAt(w, l, c.id, 9)).toBeCloseTo(2.7, 9);
    expect(clearsAt(w, l, c.id, 2.5)).toBe(2.5);
    expect(clearsAt(w, l, other.id, 9)).toBe(9);
    l.doubleBroker = { companyId: other.id, upstreamRate: 2.7, pays: true } as Load["doubleBroker"];
    expect(clearsAt(w, l, c.id, 9)).toBe(9);
  });

  it("played for five weeks with an own carrier that books its brokerage's loads by hand where it can and turns one down a day: no haul of its brokerage's clears over the ceiling as tendered, and the ledger balances", () => {
    const cfg = applyLevers(withLiveLevers(), { "unlockLadder.enabled": false, "unlockLadder.beta.enabled": false, ...EVERY_CITY_OPEN, ...walk({ overOwn: null, minPassOn: 0.85 }) });
    const w = createWorld({ cfg, net: buildNetwork(hubs, cfg), feeds: neutralFeeds, seed: 4 });
    populate(w, { freeOwnerOperators: 60, fleets: 0, brokers: 0, standIns: true } as never);
    const c = formCompany(w, { name: "Owner", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: true, human: true });
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 200_000, "test");
    must(applyAction(w, c.id, { type: "form_brokerage", name: "Brokerage", capitalFd: 110_000 }));
    const b = partnerOf(w, c)!;
    must(applyAction(w, b.id, { type: "set_vetting", tier: 0 }));
    let [raised, back] = [0, 0];
    w.listener = (e) => {
      const l = e.kind === "won" ? w.loads.get(e.loadId) : undefined;
      if (l?.brokerId !== b.id || l.carrierId !== c.id || l.tenderedAt === undefined) return;
      raised++;
      expect(l.clearedRate).toBeLessThanOrEqual((l.ceiling * l.tenderedAt) / l.shipperRate + 1e-9);
    };
    const van = vanOf(w, c);
    for (let d = 0; d < 35; d++) {
      for (let h = 0; h < 24; h++) {
        stepHour(w, ruleBotHook);
        const mine = [...w.loads.values()].filter((l) => l.brokerId === b.id && l.status === "open" && !l.hold);
        const up = h === 23 ? mine.find((l) => l.tenderedAt !== undefined && l.shipperRate > l.tenderedAt) : undefined; // once a day a raised load is offered and turned down
        if (up) {
          const rate = ownBand(w, up)[0];
          must(applyAction(w, b.id, { type: "tender_own", loadId: up.id, rate }));
          must(applyAction(w, c.id, { type: "decline_tender", loadId: up.id }));
          expect([up.shipperRate, up.ceiling]).toEqual([up.tenderedAt, rate]);
          back++;
        }
        if (van.status !== "idle") continue;
        mine.find((l) => applyAction(w, c.id, { type: "book_load", loadId: l.id, truckId: van.id }).ok);
      }
      let sum = 0;
      for (const [, fd] of w.ledger.accounts()) sum += Math.round(fd * 100);
      expect(sum).toBe(0);
    }
    expect(raised).toBeGreaterThan(0);
    expect(back).toBeGreaterThan(5);
  });
});

describe("a brokerage that isn't working", () => {
  /** Ends the first day, when the companies' fee accounts open. */
  const day = (w: World) => {
    const d = dayOf(w.t, w.cfg);
    while (dayOf(w.t, w.cfg) === d) stepHour(w);
  };

  it.each(FORMS)("%s: stopped for its carrier's unpaid fee, its loads stay as posted, and walk again once it's paid", (_name, levers) => {
    const { w, c, b } = pair({ ...levers, "token.fees.enabled": true });
    day(w);
    const l = load(w, b);
    const bill = w.fees!.co[c.id]!;
    bill.dueUsd = 10;
    expect(feeCeased(w, b)).toBe(true);
    for (let k = 1; k <= 2; k++) {
      expect(step(w, l)).toBe(false);
      expect([price(l), l.urgentSteps, "tenderedAt" in l]).toEqual([[3, 2.7, 2], k, false]);
    }
    bill.dueUsd = 0;
    expect(step(w, l)).toBe(true);
    expect(l.bookNow).toBeCloseTo(2 + ((l.ceiling - 2) * 3) / ROUNDS, 9);
  });

  it.each(FORMS)("%s: being wound up, its loads stay as they stand", (_name, levers) => {
    const { w, b } = pair(levers);
    const l = load(w, b);
    step(w, l);
    const was = price(l);
    startLiquidation(w, b);
    expect(b.liquidatingSince).not.toBeNull();
    for (let k = 1; k < ROUNDS; k++) expect(step(w, l)).toBe(false);
    expect(price(l)).toEqual(was);
  });
});

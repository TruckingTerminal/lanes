import { describe, expect, it } from "vitest";
import { applyLevers, withLiveLevers } from "@lanes/config";
import { populate, ruleBotHook } from "@lanes/agents";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import {
  applyAction, backhaulHolds, bidsFromStandingOrders, clearsAt, companyAccount, createWorld, dayOf, dispatcherWouldBid, expireTenders, feeCeased, formCompany, indexOpenLoads, laneFloorBid, nearestPayingLoad, openWindow, ownBand,
  ownFloor, ownLoadBlock, ownMost, partnerOf, payingMoves, releaseLoad, runBoardRound, startLiquidation, stepHour, tenderedRate, whySits, EQUIPMENT, type Company, type Load, type Truck, type World,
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
  /** The NPC shippers' pay the emission budget has counted, of every kind. */
  const sum = (w: World): number => Object.values(w.emission.pay).reduce((x, k) => x + k.fd, 0);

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

  it("the emission budget counts the raised pay on another person's carrier's haul, and the tendered pay on the own carrier's", () => {
    for (const own of [true, false]) {
      const { w, c, b, other } = pair({ ...walk({ overOwn: null }), ...NO_FLOOR });
      const l = load(w, b);
      openWindow(w, l, 1);
      steps(w, l, ROUNDS);
      const pay = own ? 3 : 3 * UP ** ROUNDS;
      const x = own ? c : other;
      must(applyAction(w, x.id, { type: "book_load", loadId: l.id, truckId: vanOf(w, x).id }));
      const [all, spot] = [w.emission.committedFd, sum(w)];
      for (let h = 0; h < 6 * 24 && w.loads.has(l.id); h++) stepHour(w);
      expect(w.loads.has(l.id)).toBe(false);
      expect((w.emission.committedFd - all) / l.miles).toBeCloseTo(pay, 9);
      expect((sum(w) - spot) / l.miles).toBeCloseTo(pay, 9);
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
    for (const rate of [l.bookNow, ownMost(l), floor]) {
      expect(ownLoadBlock(w, c, l, rate)).toBe(reason);
      expect(applyAction(w, c.id, { type: "place_bid", truckId: vanOf(w, c).id, loadId: l.id, rate })).toEqual({ ok: false, reason }); // one answer, whatever is bid
    }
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

  it("its dispatcher's bid raised to the lane's floor, to the cent, is made only where that is within the limit; another person's carrier's goes by the raised ceiling", () => {
    const bids = (w: World, x: Company, l: Load) => {
      x.firstHandBidDay = 0;
      must(applyAction(w, x.id, { type: "set_standing_orders", orders: [{ kind: "floor", breakEvenPlusPct: 0 }, { kind: "bid", maxDeadheadMi: 250, price: { mode: "ceilingPct", pct: 0.5 } }] }));
      return bidsFromStandingOrders(w, x, indexOpenLoads(w)).filter((y) => y.loadId === l.id).map((y) => y.rate);
    };
    for (const [ceiling, made] of [[5.106, false], [5.11, true]] as const) {
      const { w, c, b, other } = pair(walk({ overOwn: null }));
      const l = load(w, b, { refRate: 6.005, spotShipperRate: 6.6, shipperRate: 5.7, ceiling }); // the lane's floor is 5.10425: 5.11 to the cent
      expect(ownFloor(w, l)).toBeCloseTo(5.10425, 9);
      expect(laneFloorBid(w, c, l, 3)).toBe(made ? 5.11 : null);
      step(w, l);
      expect(ownMost(l)).toBeCloseTo(ceiling, 9);
      expect(laneFloorBid(w, c, l, 3)).toBe(made ? 5.11 : null); // as before the raise
      expect([bids(w, c, l), bids(w, other, l)]).toEqual([made ? [5.11] : [], [5.11]]);
      must(applyAction(w, other.id, { type: "set_standing_orders", orders: [] }));
      runBoardRound(w);
      expect([l.carrierId, l.clearedRate]).toEqual(made ? [c.id, 5.11] : [null, 0]);
    }
  });

  it("a load it won by a hand bid and released costs it the same claim however many rounds had raised it, and another person's carrier's goes by the raised Book now", () => {
    const claim = (raises: number, own: boolean) => {
      const { w, c, b, other } = pair({ ...walk({ overOwn: null }), ...NO_FLOOR });
      const l = load(w, b, { bookNow: 2.7 }); // Book now at the ceiling: 2.70 before the raises, 3.95 after four
      openWindow(w, l, 1);
      steps(w, l, raises);
      const x = own ? c : other;
      must(applyAction(w, x.id, { type: "place_bid", truckId: vanOf(w, x).id, loadId: l.id, rate: 2.6 }));
      const now = l.bookNow;
      runBoardRound(w);
      expect([l.carrierId, l.clearedRate]).toEqual([x.id, 2.6]);
      expect(l.claimRate).toBeCloseTo(own ? 2.7 : now, 9);
      const cash = w.ledger.balance(companyAccount(x.id));
      expect(releaseLoad(w, x, l)).toBeNull();
      const paid = cash - w.ledger.balance(companyAccount(x.id));
      expect(paid / l.miles).toBeCloseTo(w.cfg.windows.cancelClaimShare.early * (own ? 2.7 : now), 4);
      return paid;
    };
    expect(claim(ROUNDS, true)).toBe(claim(0, true));
    expect(claim(ROUNDS, false)).toBeCloseTo(claim(0, false) * UP ** ROUNDS, 1);
  });

  /** What the engine reads of an idle van whose owner's dispatcher bids within `mi` miles: whether the one load on the board, from Dallas to Houston, pays it. */
  const READS: [string, "origin" | "dest", number, (w: World, x: Company, van: Truck, l: Load) => boolean][] = [
    ["payingMoves, where it stands", "origin", 250, (w, x, van) => payingMoves(w, x, van).here()],
    ["payingMoves, at a hub an empty run away", "dest", 250, (w, x, van, l) => payingMoves(w, x, van).count(l.origin) > 0],
    ["whySits", "origin", 250, (w, _x, van) => whySits(w, van).limit === null],
    ["nearestPayingLoad, past its reach", "dest", 150, (w, _x, van) => nearestPayingLoad(w, van) !== null],
    ["backhaulHolds, on a run to the load's own market", "origin", 250, (w, x, van, l) => backhaulHolds(w, x, van, l.dest)],
  ];
  it.each(READS)("%s: a load whose limit is under what pays the truck doesn't pay the own carrier's once its raised ceiling is over that, and pays another person's", (_name, at, mi, pays) => {
    for (const own of [true, false]) {
      const { w, c, b, other } = pair({ ...walk({ overOwn: null }), ...NO_FLOOR, "brokerage.playerCarrierFloor": false });
      const l = load(w, b, { bookNow: 0.1 });
      const [x, k] = [own ? c : other, EQUIPMENT.length];
      w.reloadMean.fill(1);
      [w.reloadIndex[l.origin * k], w.reloadIndex[l.dest * k]] = [0.3, 0.6]; // vans wait longer at Dallas than at Houston
      x.homeHub = w.net.hubs.findIndex((h) => h.id === "ATL"); // away from home at both
      x.firstHandBidDay = 0;
      must(applyAction(w, x.id, { type: "set_standing_orders", orders: [{ kind: "floor", breakEvenPlusPct: 0, cheapOut: true }, { kind: "bid", maxDeadheadMi: mi, price: { mode: "breakEvenPlus", pct: 0 } }] }));
      const van = vanOf(w, x);
      if (at === "dest") [van.hub, van.place] = [l.dest, l.destPlace];
      const payAt = (ceiling: number) => {
        l.ceiling = ceiling;
        return pays(w, x, van, l);
      };
      let [no, least] = [0.1, 40];
      expect([payAt(no), payAt(least)]).toEqual([false, true]);
      while (least - no > 1e-9) {
        const mid = (no + least) / 2;
        if (payAt(mid)) least = mid;
        else no = mid;
      }
      [l.shipperRate, l.ceiling] = [least * 1.05, least * 0.95];
      expect(pays(w, x, van, l)).toBe(false);
      step(w, l);
      expect(l.ceiling).toBeCloseTo(least * 0.95 * UP, 9);
      expect(pays(w, x, van, l)).toBe(!own);
      if (at === "origin" && mi === 250) expect(whySits(w, van).shortPerMile > 0).toBe(own);
    }
  });

  it("the dispatcher's reason for no bid on a load whose limit is under the truck's floor and whose raised ceiling is over it is the floor, with the limit as the most it may bid; another person's carrier's bids", () => {
    for (const own of [true, false]) {
      const { w, c, b, other } = pair({ ...walk({ overOwn: null }), ...NO_FLOOR, "brokerage.playerCarrierFloor": false });
      const l = load(w, b, { bookNow: 0.1, ceiling: 0.2 });
      const x = own ? c : other, van = vanOf(w, x);
      x.firstHandBidDay = 0;
      must(applyAction(w, x.id, { type: "set_standing_orders", orders: [{ kind: "floor", breakEvenPlusPct: 0 }, { kind: "bid", maxDeadheadMi: 250, price: { mode: "breakEvenPlus", pct: 0 } }] }));
      const reads = () => {
        const r = dispatcherWouldBid(w, x, van)!;
        return { why: r.wont.get(l.id), bids: r.bids.length };
      };
      const first = reads().why;
      if (first?.kind !== "floor") throw new Error("no floor to read");
      const { floorRate } = first;
      [l.shipperRate, l.ceiling] = [floorRate * 1.05, floorRate * 0.95];
      const unraised = { why: { kind: "floor", mostRate: floorRate * 0.95, floorRate }, bids: 0 };
      expect(reads()).toEqual(unraised);
      step(w, l);
      expect(l.ceiling).toBeGreaterThan(floorRate);
      if (own) {
        const { why, bids } = reads();
        expect([why?.kind, bids]).toEqual(["floor", 0]);
        if (why?.kind === "floor") {
          expect(why.mostRate).toBeCloseTo(floorRate * 0.95, 9);
          expect(why.floorRate).toBe(floorRate);
        }
      } else expect(reads()).toEqual({ why: undefined, bids: 1 });
    }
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

  it.each(FORMS)("%s: stopped after its load was raised, the pay, the ceiling and Book now stay put, and go on at the round they're at once it's paid, never over the ceiling", (name, levers) => {
    for (const rounds of [1, 2, 3]) {
      const { w, c, b } = pair({ ...levers, "token.fees.enabled": true });
      day(w);
      const l = load(w, b);
      expect(step(w, l)).toBe(true);
      const was = price(l);
      const bill = w.fees!.co[c.id]!;
      bill.dueUsd = 10;
      for (let k = 0; k < rounds; k++) expect(step(w, l)).toBe(false);
      expect([price(l), l.urgentSteps]).toEqual([was, 1 + rounds]);
      bill.dueUsd = 0;
      for (let k = 2 + rounds; k <= ROUNDS; k++) {
        const [pay, , now] = price(l);
        expect(step(w, l)).toBe(true);
        expect(l.shipperRate).toBeGreaterThanOrEqual(pay);
        expect(l.shipperRate).toBeLessThanOrEqual(pay * UP + 1e-9); // the rounds it was stopped aren't made up
        expect(l.ceiling / l.shipperRate).toBeCloseTo(0.9, 9);
        expect(l.bookNow).toBeGreaterThanOrEqual(now);
        expect(l.bookNow).toBeLessThanOrEqual(l.ceiling);
        expect(l.bookNow).toBeCloseTo(2 + ((l.ceiling - 2) * k) / ROUNDS, 9);
      }
      if (name === "no limit") expect(l.shipperRate).toBeCloseTo(3 * UP ** (ROUNDS - rounds), 9);
      expect(step(w, l)).toBe(false);
    }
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

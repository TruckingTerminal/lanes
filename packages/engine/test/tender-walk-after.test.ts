import { describe, expect, it } from "vitest";
import { applyLevers } from "@lanes/config";
import { bookLoad, brokerBooks, companyAccount, fallOffFdNow, giveUp, noShow, openWindow, releaseLoad, stepHour, tenderedRate, type Load } from "../src/index.js";
import { LIVE, load, pair, price, ROUNDS, step, steps, UP, vanOf, walk } from "./tender-walk-world.js";

/** brokerage.tenderWalk over the range of its numbers, and what a raise leaves behind it: bookings, releases, no-shows, the bond's books. */
describe("brokerage.tenderWalk's numbers", () => {
  it("overOwn and minPassOn over their range, against the rule worked out here", () => {
    for (const overOwn of [undefined, null, -1, 0, 0.5, 1, 1.15, 2]) {
      for (const minPassOn of [undefined, -1, 0, 0.5, 0.85, 1, 1.2]) {
        for (const ceiling of [2.95, 2.7, 2.21, 1.9]) {
          const { w, b } = pair(walk({ ...(overOwn === undefined ? {} : { overOwn }), ...(minPassOn === undefined ? {} : { minPassOn }) }));
          const open = Math.min(2, ceiling);
          const l = load(w, b, { ceiling, bookNow: open });
          let [pay, most, now] = [3, ceiling, open];
          for (let k = 1; k <= ROUNDS; k++) {
            step(w, l);
            const passes = !((minPassOn ?? 0) > 0) || most >= minPassOn! * 2.6 * UP ** (k - 1) - 1e-8;
            const limit = overOwn === null ? Infinity : (overOwn ?? 1) * 2.6 * UP ** k;
            const next = passes ? Math.max(pay, Math.min(pay * UP, limit)) : pay;
            most *= next / pay;
            pay = next;
            now = Math.min(most, Math.max(now, open + ((most - open) * k) / ROUNDS));
            expect(l.shipperRate).toBeCloseTo(pay, 8);
            expect(l.ceiling).toBeCloseTo(most, 8);
            expect(l.bookNow).toBeCloseTo(now, 8);
          }
          expect(l.shipperRate).toBeLessThanOrEqual(3 * UP ** ROUNDS + 1e-9);
        }
      }
    }
  });

  it("windows.urgencyRounds 0: no load walks; at 1 there is one step, which takes Book now to the ceiling", () => {
    for (const rounds of [0, 1]) {
      const { w, b } = pair({ ...walk({ overOwn: null }), "windows.urgencyRounds": rounds });
      const l = load(w, b);
      expect([step(w, l), step(w, l)]).toEqual([rounds === 1, false]);
      expect("tenderedAt" in l).toBe(rounds === 1);
      const [pay, ceiling, now] = price(l);
      if (rounds === 0) expect([pay, ceiling, now]).toEqual([3, 2.7, 2]);
      else {
        expect(pay).toBeCloseTo(3 * UP, 9);
        expect(now).toBeCloseTo(ceiling, 9);
      }
    }
  });

  it("board.rolloverCeilingStep 0: Book now goes to the ceiling and the pay never rises", () => {
    for (const o of [{ overOwn: null }, { overOwn: 1 }, { overOwn: null, minPassOn: 0.85 }]) {
      const { w, b } = pair({ ...walk(o), "board.rolloverCeilingStep": 0 });
      const l = load(w, b);
      steps(w, l, ROUNDS);
      expect(price(l).slice(0, 2)).toEqual([3, 2.7]);
      expect(l.bookNow).toBeCloseTo(2.7, 9);
      expect("tenderedAt" in l).toBe(false);
    }
  });

  it("a load that keeps no price of the shipper's own (spotShipperRate 0): with a number for overOwn nothing is raised, with null every round raises it", () => {
    for (const [o, raised] of [[{}, false], [{ overOwn: 1 }, false], [{ overOwn: null }, true], [{ overOwn: null, minPassOn: 0.85 }, true]] as const) {
      const { w, b } = pair(walk(o));
      const l = load(w, b, { spotShipperRate: 0 });
      steps(w, l, ROUNDS);
      expect(l.shipperRate).toBeCloseTo(raised ? 3 * UP ** ROUNDS : 3, 9);
      expect(l.bookNow).toBeCloseTo(l.ceiling, 9);
    }
  });

  it("in a lever list: each number by its own path, null among them, or the three together; a bare true is no error and walks nothing", () => {
    const parts = applyLevers(LIVE, { "brokerage.tenderWalk.enabled": true, "brokerage.tenderWalk.overOwn": null, "brokerage.tenderWalk.minPassOn": 0.85 });
    const whole = applyLevers(LIVE, JSON.parse('{"brokerage.tenderWalk":{"enabled":true,"overOwn":null,"minPassOn":0.85}}') as Record<string, unknown>);
    expect(parts.brokerage.tenderWalk).toEqual({ enabled: true, overOwn: null, minPassOn: 0.85 });
    expect(whole.brokerage.tenderWalk).toEqual(parts.brokerage.tenderWalk);
    const { w, b } = pair({ "brokerage.tenderWalk": true });
    const l = load(w, b);
    expect(step(w, l)).toBe(false);
    expect(price(l)).toEqual([3, 2.7, 2]);
  });

  it("with delivery windows off no load walks", () => {
    const { w, b } = pair({ ...walk({ overOwn: null }), "windows.enabled": false });
    const l = load(w, b);
    for (let h = 0; h < 36; h++) stepHour(w);
    expect(l.shipperRate).toBe(3);
    expect("tenderedAt" in l).toBe(false);
  });
});

describe("a load the walk has raised", () => {
  it("booked, released and stepped on: the rounds and the pay go on from where they were, no more steps than rounds", () => {
    const { w, b, other } = pair(walk({ overOwn: null }));
    const l = load(w, b);
    openWindow(w, l, 1);
    steps(w, l, 2);
    const was = price(l);
    expect(bookLoad(w, other, vanOf(w, other), l, 0, true)).toBeNull();
    expect(l.clearedRate).toBe(was[2]);
    expect(releaseLoad(w, other, l)).toBeNull();
    expect([l.status, l.urgentSteps, price(l)]).toEqual(["open", 2, was]);
    steps(w, l, ROUNDS + 1);
    expect(l.urgentSteps).toBe(ROUNDS);
    expect(l.shipperRate).toBeCloseTo(3 * UP ** ROUNDS, 9);
    expect(l.bookNow).toBeCloseTo(l.ceiling, 9);
    expect(tenderedRate(l)).toBe(3);
  });

  it("holds the bond's room at its raised ceiling while it's posted, and at what it cleared at once booked", () => {
    const { w, b, other } = pair(walk({ overOwn: null }));
    const l = load(w, b);
    openWindow(w, l, 1);
    for (let k = 0; k <= 2; k++) {
      if (k > 0) step(w, l);
      expect(brokerBooks(w).get(b.id)!.postedFd).toBeCloseTo(2.7 * UP ** k * l.miles, 9);
    }
    expect(bookLoad(w, other, vanOf(w, other), l, 0, true)).toBeNull();
    const k = brokerBooks(w).get(b.id)!;
    expect([k.postedFd, k.apFd]).toEqual([0, l.clearedRate * l.miles]);
  });

  it("lost to a no-show: its carrier's claim goes by the pay it booked at, and the brokerage's charge by what the shipper tendered the load at", () => {
    const cost = [0, ROUNDS].map((raises) => {
      const { w, b, other } = pair(walk({ overOwn: null }));
      const l = load(w, b);
      openWindow(w, l, 1);
      steps(w, l, raises);
      l.bookNow = l.ceiling;
      expect(bookLoad(w, other, vanOf(w, other), l, 0, true)).toBeNull();
      const charge = fallOffFdNow(w, l);
      const cash = w.ledger.balance(companyAccount(b.id));
      noShow(w, l);
      expect(l.status).toBe("expired");
      const claim = w.ledger.balance(companyAccount(b.id)) - cash + charge;
      expect(claim / (l.clearedRate * l.miles)).toBeCloseTo(w.cfg.windows.noShowClaimShare, 3);
      return charge;
    });
    expect(cost[1]).toBe(cost[0]);
  });

  it("re-posted by its carrier, it stands as that carrier posted it, and its loss is charged on what the shipper tendered it at", () => {
    const { w, b, other } = pair(walk({ overOwn: null }));
    const l = load(w, b);
    const said = fallOffFdNow(w, l);
    steps(w, l, 2);
    const was = price(l);
    l.doubleBroker = { companyId: other.id, upstreamRate: l.ceiling, pays: true } as Load["doubleBroker"];
    expect(step(w, l)).toBe(false);
    expect(price(l)).toEqual(was);
    expect(fallOffFdNow(w, l)).toBe(said);
    giveUp(w, l);
    expect(b.operating.costFd).toBeCloseTo(said, 9);
  });
});

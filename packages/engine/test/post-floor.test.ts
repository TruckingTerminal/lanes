import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { applyAction, brokerageLog, centUp, companyAccount, createWorld, declineHeld, formCompany, holdsAtEnd, laneRate, ownLoadBlock, postFloor, postHeld, type Company, type Load, type World } from "../src/index.js";

/**
 * brokerage.ts postFloor, for the page's posting card: for a tender a person's brokerage holds or is offered, the lane's
 * floor a mile other people's carriers are held to on it once posted (brokerage.playerCarrierFloor), read at a ceiling
 * (by default the one the post would give), and whether that ceiling sits under it. Reads only. And
 * brokerage.refusePostUnderFloor: a hand post under the floor is refused with its own reason, and the standing order
 * declines a tender whose shipper's whole rate is under it.
 */
const LIVE = gameRunWorld();
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const HOU = hubIdx("HOU");

const cfgWith = (on: boolean, refuse = false): EconomyConfig =>
  applyLevers(LIVE, { "brokerage.playerCarrierFloor": on, "brokerage.refusePostUnderFloor": refuse, "breakdowns.per1000MiNew": 0, "token.payment.factoring.contract.enabled": false });

function company(w: World, name: string, role: "carrier" | "broker", human: boolean): Company {
  const c = formCompany(w, { name, role, homeHubId: "DAL", strategy: "test", orders: [], freePath: role === "carrier", human });
  c.orders = role === "broker" ? [{ kind: "broker", marginPct: 0.15, maxOpenLoads: 10 }] : [];
  c.firstHandBidDay = 0;
  c.minBrokerCredit = 0;
  c.authority.since -= 400;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  return c;
}

/** A Dallas to Houston van tender held for `broker` (drawn at a 10% margin), shipper's rate 3 a mile. */
function held(w: World, broker: Company): Load {
  const lane = net.lanes.find((l) => l.origin === DAL && l.dest === HOU)!;
  const l: Load = {
    id: w.nextLoadId++, laneId: lane.id, origin: DAL, dest: HOU, miles: lane.miles, equipment: "van",
    brokerId: broker.id, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 3, spotShipperRate: 3, refRate: 2.5, ceiling: 3, bookNow: 2.9,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: PLACE_OF_HUB[DAL]!, destPlace: PLACE_OF_HUB[HOU]!, appointmentT: 1e12, slotT: 0, routeHours: lane.miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    hold: { brokerId: broker.id, until: w.t + 600, declinable: true, marginPct: 0.1 },
  };
  w.loads.set(l.id, l);
  return l;
}

function world(on: boolean, refuse = false): World {
  const w = createWorld({ cfg: cfgWith(on, refuse), net, feeds: neutralFeeds, seed: 6 });
  w.loads.clear();
  return w;
}

describe("postFloor", () => {
  it("null with brokerage.playerCarrierFloor off, for an AI broker, and for a load that is not the brokerage's tender", () => {
    const off = world(false);
    expect(postFloor(off, company(off, "Brokerage", "broker", true), held(off, off.companies.at(-1)!))).toBeNull();
    const w = world(true);
    const ai = company(w, "AI Broker", "broker", false);
    expect(postFloor(w, ai, held(w, ai))).toBeNull();
    const mine = company(w, "Brokerage", "broker", true);
    const other = company(w, "Other Brokerage", "broker", true);
    expect(postFloor(w, mine, held(w, other))).toBeNull();
  });

  it("a held tender: by default the ceiling the post would give, the lane's floor to the cent, and whether the ceiling sits under it", () => {
    const w = world(true);
    const b = company(w, "Brokerage", "broker", true);
    const l = held(w, b);
    brokerageLog(w).laneRates[l.laneId] = [3.4, 10];
    const pf = postFloor(w, b, l)!;
    expect(pf.ceiling).toBeCloseTo(3 * (1 - 0.1), 12); // the order's 15% held to the 10% the tender was drawn at
    expect(pf.floor).toBe(centUp(3.4 * w.cfg.brokerage.band[0]));
    expect(pf.under).toBe(2.7 < 3.4 * w.cfg.brokerage.band[0]);
    expect(postFloor(w, b, l, 10)!.under).toBe(false);
    expect(postFloor(w, b, l, 0.5)!.under).toBe(true);
    expect(l.ceiling).toBe(3); // reads only
  });

  it("as the post goes: a person's carrier at the posted ceiling is refused exactly where postFloor said under", () => {
    for (const rate of [2.0, 3.4, 5.0]) {
      const w = world(true);
      const b = company(w, "Brokerage", "broker", true);
      const carrier = company(w, "Carrier", "carrier", true);
      const l = held(w, b);
      brokerageLog(w).laneRates[l.laneId] = [rate, 10];
      const pf = postFloor(w, b, l)!;
      expect(postHeld(w, b, l)).toBeNull();
      expect(l.ceiling).toBeCloseTo(pf.ceiling, 12);
      expect(ownLoadBlock(w, carrier, l, l.ceiling) !== null).toBe(pf.under);
    }
  });

  it("an offered tender reads the load's own ceiling; with no clears yet, laneRate's fallback, and the brokerage log is not started", () => {
    const w = world(true);
    const b = company(w, "Brokerage", "broker", true);
    const l = held(w, b);
    l.hold = undefined;
    l.tenderedTo = b.id;
    expect(w.brokerageLog).toBeUndefined();
    const pf = postFloor(w, b, l)!;
    expect(w.brokerageLog).toBeUndefined();
    expect(pf.ceiling).toBe(3);
    expect(pf.floor).toBe(centUp(laneRate({ ...w, brokerageLog: undefined } as World, l) * w.cfg.brokerage.band[0]));
  });
});

describe("brokerage.refusePostUnderFloor", () => {
  it("is off in the base config, on in the live levers and off in a world of the game's companies; it can be set by its config path", () => {
    expect(economyConfig.brokerage.refusePostUnderFloor ?? false).toBe(false);
    expect(withLiveLevers().brokerage.refusePostUnderFloor).toBe(true);
    expect(LIVE.brokerage.refusePostUnderFloor).toBe(false);
    expect(cfgWith(true, true).brokerage.refusePostUnderFloor).toBe(true);
  });

  it("a hand post at a ceiling under the lane's floor: on, refused with its own reason and the tender still held; off, posted", () => {
    for (const refuse of [false, true]) {
      const w = world(true, refuse);
      const b = company(w, "Brokerage", "broker", true);
      const l = held(w, b);
      brokerageLog(w).laneRates[l.laneId] = [3.6, 10];
      expect(postFloor(w, b, l, 3 * 0.9)!.under).toBe(true);
      const r = applyAction(w, b.id, { type: "post_tender", loadId: l.id, marginPct: 0.1 });
      if (refuse) {
        expect(r.ok).toBe(false);
        expect((r as { reason: string }).reason).toContain(`lane's floor of ${centUp(3.6 * w.cfg.brokerage.band[0]).toFixed(2)}/mi`);
        expect(l.hold?.brokerId).toBe(b.id);
      } else {
        expect(r).toEqual({ ok: true });
        expect(l.hold).toBeUndefined();
      }
    }
  });

  it("a hand post over the floor goes through, on or off", () => {
    for (const refuse of [false, true]) {
      const w = world(true, refuse);
      const b = company(w, "Brokerage", "broker", true);
      const l = held(w, b);
      brokerageLog(w).laneRates[l.laneId] = [2.0, 10];
      expect(applyAction(w, b.id, { type: "post_tender", loadId: l.id, marginPct: 0.1 })).toEqual({ ok: true });
    }
  });

  it("at the hold's end: on, the standing order declines a tender whose shipper's rate is under the floor, and posts one over it; off, posts both", () => {
    for (const refuse of [false, true]) {
      const w = world(true, refuse);
      const b = company(w, "Brokerage", "broker", true);
      const under = held(w, b);
      const over = held(w, b);
      over.laneId = net.lanes.find((x) => x.origin === DAL && x.dest !== HOU)!.id;
      brokerageLog(w).laneRates[under.laneId] = [4.0, 10]; // floor over the shipper's 3
      brokerageLog(w).laneRates[over.laneId] = [2.0, 10];
      expect(postFloor(w, b, under, under.shipperRate)!.under).toBe(true);
      expect(postFloor(w, b, over, over.shipperRate)!.under).toBe(false);
      w.t = under.hold!.until;
      holdsAtEnd(w);
      expect(over.hold).toBeUndefined();
      expect(over.brokerId).toBe(b.id); // posted
      expect(under.hold).toBeUndefined();
      expect(under.brokerId).toBe(refuse ? null : b.id); // declined: the shipper's own freight
      expect(brokerageLog(w).holds.declinedUnderFloor ?? 0).toBe(refuse ? 1 : 0);
    }
  });

  it("needs brokerage.playerCarrierFloor: without it, posts as before", () => {
    const w = world(false, true);
    const b = company(w, "Brokerage", "broker", true);
    const l = held(w, b);
    brokerageLog(w).laneRates[l.laneId] = [4.0, 10];
    expect(applyAction(w, b.id, { type: "post_tender", loadId: l.id, marginPct: 0.1 })).toEqual({ ok: true });
  });
});

describe("brokerage.refusePostUnderFloor: the refusal's reason and the hold's end", () => {
  /** The owner's hand post of `l` at `marginPct`: the refusal's reason, or null where it posted. */
  const post = (w: World, b: Company, l: Load, marginPct = 0.1): string | null => {
    const r = applyAction(w, b.id, { type: "post_tender", loadId: l.id, marginPct });
    return r.ok ? null : (r as { reason: string }).reason;
  };

  it("the shipper's whole rate under the floor: a tender is told to decline it; a load the carrier passed, that it can't be declined and posts when the hold ends", () => {
    for (const passed of [false, true]) {
      const w = world(true, true);
      const b = company(w, "Brokerage", "broker", true);
      const l = held(w, b);
      l.hold!.declinable = !passed;
      brokerageLog(w).laneRates[l.laneId] = [4.0, 10]; // the floor over the shipper's 3
      expect(postFloor(w, b, l, l.shipperRate)!.under).toBe(true);
      const why = post(w, b, l)!;
      expect(why).toContain(`Even with no margin, the shipper's rate is under the lane's floor of ${centUp(4.0 * w.cfg.brokerage.band[0]).toFixed(2)}/mi`);
      expect(why).not.toContain("lower margin");
      expect(why.includes("Decline it.")).toBe(!passed);
      expect(why.includes("You can't decline a load your carrier passed to you, so it posts when the hold ends")).toBe(passed);
      expect(post(w, b, l, 0)).toBe(why); // no margin clears it
      expect(l.hold?.brokerId).toBe(b.id);
      expect(declineHeld(w, b, l) === null).toBe(!passed); // as the reason says
    }
  });

  it("only the margin asked under the floor: told to post at a lower margin, which goes through, and to decline it only where it can be", () => {
    for (const passed of [false, true]) {
      const w = world(true, true);
      const b = company(w, "Brokerage", "broker", true);
      const l = held(w, b);
      l.hold!.declinable = !passed;
      brokerageLog(w).laneRates[l.laneId] = [3.4, 10];
      expect(postFloor(w, b, l, l.shipperRate)!.under).toBe(false);
      expect(postFloor(w, b, l, l.shipperRate * 0.9)!.under).toBe(true);
      const why = post(w, b, l)!;
      expect(why).toContain(`At this margin, the load pays less than the lane's floor of ${centUp(3.4 * w.cfg.brokerage.band[0]).toFixed(2)}/mi`);
      expect(why).toContain("Post it at a lower margin");
      expect(why.includes("or decline it.")).toBe(!passed);
      expect(why.includes("can't decline")).toBe(passed);
      expect(post(w, b, l, 0.03)).toBeNull(); // 2.91 a mile clears the floor
      expect(l.hold).toBeUndefined();
      expect(l.ceiling).toBeCloseTo(3 * 0.97, 12);
    }
  });

  it("a load the carrier passed, its shipper's whole rate under the floor, at the hold's end: posted, with the standing order at its margin and without at the default margin, on or off", () => {
    for (const refuse of [false, true]) {
      for (const withOrder of [false, true]) {
        const w = world(true, refuse);
        const b = company(w, "Brokerage", "broker", true);
        if (!withOrder) b.orders = [];
        const l = held(w, b);
        l.hold!.declinable = false;
        brokerageLog(w).laneRates[l.laneId] = [4.0, 10];
        expect(postFloor(w, b, l, l.shipperRate)!.under).toBe(true);
        w.t = l.hold!.until;
        holdsAtEnd(w);
        expect(l.hold).toBeUndefined();
        expect(l.brokerId).toBe(b.id); // posted, not declined
        expect(l.ceiling).toBeCloseTo(3 * (1 - (withOrder ? 0.1 : w.cfg.brokerage.defaultMarginPct)), 12);
        expect(brokerageLog(w).holds.declinedUnderFloor ?? 0).toBe(0);
        expect(brokerageLog(w).holds.passedPosted).toBe(withOrder ? 0 : 1);
      }
    }
  });

  it("a tender whose shipper's whole rate clears the floor while the order's margin does not, at the hold's end: posted at the order's margin under the floor, on or off", () => {
    for (const refuse of [false, true]) {
      const w = world(true, refuse);
      const b = company(w, "Brokerage", "broker", true);
      const l = held(w, b);
      brokerageLog(w).laneRates[l.laneId] = [3.4, 10];
      expect(postFloor(w, b, l, l.shipperRate)!.under).toBe(false);
      expect(postFloor(w, b, l)!.under).toBe(true); // at the order's margin (held to the 10% it was drawn at)
      w.t = l.hold!.until;
      holdsAtEnd(w);
      expect(l.hold).toBeUndefined();
      expect(l.brokerId).toBe(b.id);
      expect(l.ceiling).toBeCloseTo(3 * 0.9, 12);
      expect(brokerageLog(w).holds.declinedUnderFloor ?? 0).toBe(0);
      expect(brokerageLog(w).holds.declined).toBe(0);
    }
  });
});

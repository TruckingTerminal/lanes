import "./seed.js";
import { describe, expect, it } from "vitest";
import { bidsFromStandingOrders, dispatchLogOf, dispatchProfile, emptyMiles, indexOpenLoads, operatingTrucks, placeToll, profitAt, rentCreditFd, settlementShare, trueBreakEven as engineBreakEven } from "@lanes/engine";
import { boardRows, profitOver } from "../src/board.js";
import { trueBreakEven } from "../src/breakeven.js";
import { TestGame } from "../src/game.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * The dispatcher's limits, rule 1 (dispatcher.limits.enabled): a human company's dispatcher prices on the load card's
 * break-even, the engine's one figure (standingOrders.ts trueBreakEven), so the card and the dispatcher never disagree.
 */
describe("the card's break-even is the dispatcher's (dispatcher.limits)", () => {
  it("the page's break-even is the engine's figure, to the last bit", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const c = g.join("Card Freight", "oo", "LAX")!;
    const truck = g.w.trucksByCompany.get(c.id)![0]!;
    const prof = dispatchProfile(g.w, c, operatingTrucks(g.w, c.id));
    const rows = boardRows(g.w, c, truck, { dest: "any", maxDh: 300, query: "" });
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      // The empty miles as the board prices them (world.ts emptyMiles: the road's for a human company with
      // board.roadMilesHuman, live since 0.27.0; the estimate with it off).
      const dh = emptyMiles(g.w, c, truck.place, r.l.originPlace);
      const tolls = placeToll(g.w, truck.place, r.l.originPlace);
      expect(r.be).toBe(engineBreakEven(g.w, truck, r.l, dh, tolls, prof.foresightDays, prof.reloadWeight));
      expect(trueBreakEven(g.w, truck, r.l, dh, tolls, prof.foresightDays, prof.reloadWeight)).toBe(r.be);
    }
  });

  it("with the switch on, every bid the dispatcher logs carries the board card's break-even for that load", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const c = g.join("Card Freight", "oo", "LAX")!;
    const truck = g.w.trucksByCompany.get(c.id)![0]!;
    expect(c.human).toBe(true);
    g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, enabled: true, defaultRegionMi: null } } };
    c.orders = [{ kind: "bid", maxDeadheadMi: 300, price: { mode: "breakEvenPlus", pct: 0 } }, { kind: "floor", breakEvenPlusPct: 0 }];
    c.firstHandBidDay = 0;
    const bids = bidsFromStandingOrders(g.w, c, indexOpenLoads(g.w));
    expect(bids.length).toBeGreaterThan(0);
    const rows = new Map(boardRows(g.w, c, truck, { dest: "any", maxDh: 300, query: "" }).map((r) => [r.l.id, r]));
    const logged = dispatchLogOf(g.w, c.id).filter((e) => e.kind === "bid");
    expect(logged.length).toBe(bids.length);
    for (const e of logged) expect(e.breakEven).toBe(rows.get(e.loadId)!.be);
  });
});

/**
 * A truck that sits (dispatcher.limits.rentCredit): the page's break-even and every profit it shows
 * are the engine's (standingOrders.ts trueBreakEven, profitAt), so the chip, the card and the dispatcher's floor agree.
 */
describe("the page's break-even and profit are the engine's with the rent credit on", () => {
  it("every board row's break-even and profit at book-now are the engine's, to the last bit, and the credit moves them", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const c = g.join("Card Freight", "oo", "LAX")!;
    const truck = g.w.trucksByCompany.get(c.id)![0]!;
    expect(c.human).toBe(true);
    expect(truck.lease).toBe("npc");
    // The credit off for the "before" rows (it is live since 0.27.0), every other lever as the page has it.
    g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, rentCredit: { enabled: false, share: 1 } } } };
    const off = new Map(boardRows(g.w, c, truck, { dest: "any", maxDh: 300, query: "" }).map((r) => [r.l.id, r]));
    g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, rentCredit: { enabled: true, share: 1 } } } };
    const prof = dispatchProfile(g.w, c, operatingTrucks(g.w, c.id));
    const rows = boardRows(g.w, c, truck, { dest: "any", maxDh: 300, query: "" });
    expect(rows.length).toBeGreaterThan(0);
    let moved = 0;
    for (const r of rows) {
      // The empty miles as the board prices them (world.ts emptyMiles: the road's for a human company with
      // board.roadMilesHuman, live since 0.27.0; the estimate with it off).
      const dh = emptyMiles(g.w, c, truck.place, r.l.originPlace);
      const tolls = placeToll(g.w, truck.place, r.l.originPlace);
      expect(r.be).toBe(engineBreakEven(g.w, truck, r.l, dh, tolls, prof.foresightDays, prof.reloadWeight));
      expect(r.profitBook).toBe(profitAt(g.w, truck, r.l.bookNow, r.be, r.l.miles, r.l));
      expect(profitOver(g.w, truck, r.l.bookNow, r.be, r.l.miles, r.l)).toBe(r.profitBook);
      expect(rentCreditFd(g.w, truck, r.l)).toBeGreaterThan(0);
      if (r.be < off.get(r.l.id)!.be) moved++;
    }
    expect(moved).toBe(rows.length);
    // Without the load, the profit is the old arithmetic, as before.
    const r = rows[0]!;
    expect(profitOver(g.w, truck, r.l.bookNow, r.be, r.l.miles)).toBe((r.l.bookNow - r.be) * r.l.miles * (1 - g.w.cfg.costs.npcLeaseShareOfGross - settlementShare(g.w.cfg)));
  });
});

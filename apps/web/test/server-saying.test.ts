import "./seed.js";
import { beforeAll, describe, expect, it } from "vitest";
import type { World } from "@lanes/engine";
import { TestGame } from "../src/game.js";
import type { LiveAction } from "../src/live.js";
import { freeName, NAME_TAKEN, nameTaken } from "../src/names.js";
import { asReason } from "../src/server/reasons.js";
import { saying } from "../src/server/saying.js";

/** An order named inside a sentence (server/saying.ts), and a new company's name (names.ts). */

let w: World;
beforeAll(async () => {
  const g = await TestGame.create(undefined, undefined, 91_303);
  for (let h = 0; h < 8; h++) g.stepHour();
  w = g.w;
}, 60_000);

describe("an order inside a sentence", () => {
  it("names a load by its cities, a truck by the player's number, and never the world's own numbers", () => {
    const l = [...w.loads.values()][0]!;
    const lane = `${w.net.places[l.originPlace]!.name} to ${w.net.places[l.destPlace]!.name}`;
    const by = (a: LiveAction): string => saying(w, a);
    expect(by({ type: "book_load", truckId: 9_999, loadId: l.id })).toBe(`booking ${lane} for a truck`);
    expect(by({ type: "place_bid", truckId: 9_999, loadId: l.id, rate: 5.674 })).toBe(`your 5.67/mi bid on ${lane} (a truck)`);
    expect(by({ type: "decline_tender", loadId: l.id })).toBe(`passing on the ${lane} load`);
    expect(by({ type: "book_load", truckId: 9_999, loadId: 88_888 })).toBe("booking a load for a truck");
    expect(by({ type: "accept_contract", contractId: 77_777 })).toBe("taking a contract");
    expect(by({ type: "reposition_truck", truckId: 9_999, hubId: "DAL" })).toBe("sending a truck empty to Dallas");
  });

  it("starts with a small letter and has no period, city code or number sign, whatever the order", () => {
    const id = { truckId: 1, loadId: 1, staffId: 1, contractId: 1, loanId: 1, trailerId: 1, saleId: 1, offerId: 1, listingId: 1, orderId: 1, businessId: 1, receivableId: 1, dealershipId: 1, targetId: 1, siteId: 1 };
    const say: Record<LiveAction["type"], object> = {
      join: { name: "Prairie Wind Lines", hub: "DAL", look: "m" }, set_standing_orders: { orders: [] }, buy_asset: { tier: "workhorse", trailer: "van", replaceNpcLease: false }, expedite_order: {}, buy_trailer: { trailer: "reefer" }, trade_in: {},
      offer_lease: { weeklyFd: 900, minWeeks: 4 }, withdraw_lease_offer: {}, take_lease: {}, list_asset_sale: { kind: "yard", refId: 1, askFd: 90_000 }, withdraw_asset_sale: {}, buy_asset_sale: {}, swap_trailer: {}, rent_trailer: { trailer: "flatbed" }, refurbish_trailer: {},
      scrap_truck: {}, scrap_trailer: {}, list_trailer: { askFd: 1, floorFd: 1, stepFd: 1 }, rebuild_truck: {}, park_truck: {}, unpark_truck: {}, list_truck: { askFd: 1, floorFd: 1, stepFd: 1 }, withdraw_listing: {}, buy_listing: {}, hire_crew: {}, post_bounty: { fd: 500 },
      buy_logbook_boost: { milestone: "x" }, fit_security: { item: "camera" }, deposit_finance: { amountFd: 5 }, withdraw_finance: { amountFd: 5 }, borrow: { amountFd: 5_000 }, repay_loan: {}, cure_loan: {}, pay_off_loan: {}, buy_facility: { facility: "coldStorage", hubId: "ATL" },
      lease_truck: { trailer: "van" }, place_bid: { rate: 2.4 }, cancel_bid: {}, release_load: {}, keep_load: {}, book_load: {}, send_home: {}, call_off_home: {}, accept_contract: {}, decline_contract: {}, accept_tender: {}, decline_tender: {}, cash_invoice: {}, reserve_deposit: { fd: 100 },
      reserve_withdraw: { fd: 100 }, send_driver: {}, form_brokerage: { name: "Prairie Wind Brokerage", capitalFd: 1 }, transfer_capital: { fd: 100 }, post_tender: {}, pass_tender: {}, tender_own: { rate: 2 }, reposition_truck: { hubId: "HOU" }, buy_fd: { usd: 20 }, bid_auction: { usd: 20 },
      cancel_withdrawal: {}, sell_fd: { fd: 100 }, pay_fee: { in: "usd", prepayWeeks: 2 }, set_pro: { on: true }, set_fee_from_cash: { on: true }, stake_fd: { fd: 100 }, unstake_fd: { fd: 100, instant: true }, deposit_pool: { line: "surety", amountFd: 5 }, withdraw_pool: { line: "surety", amountFd: 5 },
      set_pay_terms: { terms: "net" }, buy_item: { item: "apu", pay: "fd" }, buy_business: { kind: "shop", hubId: "CHI" }, set_shop_markup: { markup: 1.2 }, set_parking_price: { fd: 20 }, add_parking: {}, claim_airdrop_now: {}, offer_fd: { amountFd: 100, minPriceUsd: 1 }, return_lease: {},
      offer_staff: { pay: 1 }, release_staff: {}, set_staff_pay: { pay: 1 }, assign_driver: {}, set_auto_staff: { on: true }, standing_seen: { tier: 1 }, set_compliance: { policy: {} }, set_night_stop: { choice: "town" }, fix_defects: {}, set_vetting: { tier: 1 }, refile_authority: {},
      rebroker_load: { rate: 2, pay: true }, steal_load: {}, wait: {},
    };
    for (const [type, more] of Object.entries(say)) {
      const text = saying(w, { type, ...id, ...more } as unknown as LiveAction);
      expect(text, type).toMatch(/^[a-z].*[^.]$/);
      expect(text, type).not.toMatch(/#|→|undefined|NaN|_|\b(?!FD\b|APU\b)[A-Z]{3}\b/);
      expect(text.length, type).toBeLessThanOrEqual(70);
    }
  });
});

describe("a refusal's form", () => {
  it("has a small first letter, and a period only at the end of two sentences", () => {
    expect(asReason("That order is too long to send.")).toBe("that order is too long to send");
    expect(asReason("You've sent a lot. Wait a moment")).toBe("you've sent a lot. Wait a moment.");
    expect(asReason("")).toBe("");
  });
});

describe("a new company's name", () => {
  const of = (...names: string[]): World => ({ companies: names.map((name) => ({ name })) }) as unknown as World;

  it("is taken whatever its capitals and spaces are", () => {
    const x = of("Prairie Wind Lines");
    for (const n of ["Prairie Wind Lines", "  prairie  WIND lines ", "PRAIRIE\u00a0WIND LINES"]) expect([n, nameTaken(x, n)]).toEqual([n, true]);
    for (const n of ["Prairie Wind", "Prairie Wind Lines 2", "PrairieWind Lines"]) expect([n, nameTaken(x, n)]).toEqual([n, false]);
    // A company has the first 32 letters of a longer name.
    expect(nameTaken(of("Prairie Wind And Mountain Freight"), "Prairie Wind And Mountain Freight Lines")).toBe(true);
    expect(NAME_TAKEN).toBe("That name is taken. Pick another one.");
  });

  it("is suggested as ever while it is free, then with other endings, then with a number", () => {
    const names: string[] = [];
    for (let i = 0; i < 9; i++) names.push(freeName(of(...names), "Trinity River Freight"));
    expect(names).toEqual(["Trinity River Freight", "Trinity River Hauling", "Trinity River Lines", "Trinity River Carriers", "Trinity River Transport", "Trinity River Trucking", "Trinity River Freight 2", "Trinity River Freight 3", "Trinity River Freight 4"]);
    expect(freeName(of("Scioto Freight Lines"), "Scioto Freight Lines")).toBe("Scioto Hauling");
    expect(freeName(of("Lakefront Hauling", "LAKEFRONT LINES"), "Lakefront Hauling")).toBe("Lakefront Carriers");
  });
});

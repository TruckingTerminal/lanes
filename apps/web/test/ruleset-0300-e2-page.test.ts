import "./seed.js";
import { describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import {
  addTruck,
  applyAction,
  bestSource,
  companyAccount,
  createWorld,
  financedCashNeed,
  formCompany,
  monthlyFactory,
  NEW_TRUCK,
  stockParts,
  type Company,
  type World,
} from "@lanes/engine";
import { lineOf, openMonth, watchBooks } from "../src/books.js";
import { scrap as scrapLines, scrapCreditLine } from "../src/confirmspecs.js";
import { CONFIRM, MONTH } from "../src/copy.js";
import { buyPlan, newPartsFor, taxLines, trailerBuy } from "../src/finance.js";
import { fdFull, shortDate } from "../src/format.js";
import { GAME_CONFIG } from "../src/game.js";
import { guidePages } from "../src/guide.js";

/**
 * The tax on new trucks and trailers on the page (costs.newEquipmentTax; engine newEquipmentTax.ts): the buy sheet's two tax
 * lines and their reasons, its totals from the engine's own figures; what scrapping earns; the books' own line; the guide.
 * With the switch off the page says and counts what it did before.
 */
const ON: EconomyConfig = {
  ...GAME_CONFIG,
  breakdowns: { ...GAME_CONFIG.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...GAME_CONFIG.unlockLadder, enabled: false, beta: { ...GAME_CONFIG.unlockLadder.beta, enabled: false } },
};
const BARE = applyLevers(ON, { "costs.newEquipmentTax.firstNewFree": false, "costs.newEquipmentTax.scrapCredit.enabled": false });
const CREDITS = applyLevers(ON, { "costs.newEquipmentTax.firstNewFree": false });
const OFF = applyLevers(ON, { "costs.newEquipmentTax.enabled": false });
const net = buildNetwork(hubs, ON);
const DAY = ON.time.gameMinutesPerDay;
const SALES = ON.costs.salesTax.pct;
const PCT = ON.costs.newEquipmentTax.pct;

const world = (cfg: EconomyConfig, seed = 7): World => createWorld({ cfg, net, feeds: neutralFeeds, seed });
const company = (w: World, name: string): Company => formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
const cash = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));
function setCash(w: World, c: Company, fd: number): void {
  const d = Math.round((fd - cash(w, c)) * 100) / 100;
  if (d > 0) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), d, "test");
  else if (d < 0) w.ledger.post(w.t, companyAccount(c.id), "sink:fines", -d, "test");
}
const rig = { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false } as const;
const RIG = 182_000;

describe("the buy sheet", () => {
  it("shows the sales tax and the new equipment tax as two lines, and counts both in cash and on a loan", () => {
    const w = world(BARE);
    const c = company(w, "Sheet");
    const parts = newPartsFor(w, c, rig, RIG);
    expect(parts).toEqual({ tractorFd: 140_000, trailerFd: 42_000 });
    const p = buyPlan(w, c, RIG, false, NEW_TRUCK, parts);
    expect(p.newTax.totalFd).toBeCloseTo(9_100, 6);
    expect(p.cashNeed).toBeCloseTo(203_840, 6);
    expect(p.loan!.cashNeed).toBeCloseTo(financedCashNeed(w, c, RIG, NEW_TRUCK, parts), 6);
    expect(p.loan!.cashNeed).toBeCloseTo(73_127.6, 6);
    expect(p.loan!.taxInFd).toBeCloseTo(9_100, 6);
    expect(taxLines(w, p, "Sales tax")).toEqual([
      ["Sales tax", "12,740 FD"],
      ["New equipment tax", "9,100 FD"],
    ]);
    // On the loan the tax is in it, and the lines say so; with `financed` off it is cash at signing.
    expect(taxLines(w, p, "Sales tax", true)![1]).toEqual(["New equipment tax", "9,100 FD, in the loan"]);
    const atSigning = world(applyLevers(BARE, { "costs.newEquipmentTax.financed": false }));
    const s = company(atSigning, "Signing");
    const q = buyPlan(atSigning, s, RIG, false, NEW_TRUCK, newPartsFor(atSigning, s, rig, RIG));
    expect(q.loan!.cashNeed).toBeCloseTo(79_352, 6);
    expect(taxLines(atSigning, q, "Sales tax", true)![1]).toEqual(["New equipment tax", "9,100 FD"]);
    // The sheet's figures are what the engine takes, on a loan and in cash.
    const l = world(BARE);
    const b = company(l, "Borrower");
    setCash(l, b, 100_000);
    expect(applyAction(l, b.id, { ...rig, finance: true }).ok).toBe(true);
    expect(100_000 - cash(l, b)).toBeCloseTo(p.loan!.cashNeed, 6);
    expect(l.purchaseLoans[0]!.originalFd).toBeCloseTo(p.loan!.loanFd, 6);
    setCash(w, c, 300_000);
    expect(applyAction(w, c.id, rig).ok).toBe(true);
    expect(300_000 - cash(w, c)).toBeCloseTo(p.cashNeed, 6);
  });

  it("reads 0 FD with the reason where it is waived", () => {
    const w = world(ON);
    const c = company(w, "First");
    const first = buyPlan(w, c, RIG, false, NEW_TRUCK, newPartsFor(w, c, rig, RIG));
    expect(first.cashNeed).toBeCloseTo(RIG * (1 + SALES), 6);
    expect(taxLines(w, first, "Sales tax")![1]).toEqual(["New equipment tax", "0 FD: your first new truck"]);
    // A scrap credit on the tractor only: the trailer still owes it, and the line names the tractor.
    const v = world(CREDITS);
    const d = company(v, "Credit");
    const t = addTruck(v, d, "owned", "workhorse", "van");
    v.t += 84 * DAY;
    expect(applyAction(v, d.id, { type: "scrap_truck", truckId: t.id }).ok).toBe(true);
    const plan = buyPlan(v, d, RIG, false, NEW_TRUCK, newPartsFor(v, d, rig, RIG));
    expect(taxLines(v, plan, "Sales tax")![1]).toEqual(["New equipment tax", `2,100 FD: none on the tractor, because you scrapped a truck on ${shortDate(84)}`]);
    const alone = buyPlan(v, d, 140_000, false, NEW_TRUCK, newPartsFor(v, d, { ...rig, tractorOnly: true }, 140_000));
    expect(taxLines(v, alone, "Sales tax")![1]).toEqual(["New equipment tax", `0 FD: you scrapped a truck on ${shortDate(84)}`]);
  });

  it("charges nothing new on the used lot, a listing or dollars, and a trailer alone by the same name", () => {
    const w = world(BARE);
    const c = company(w, "Used");
    expect(newPartsFor(w, c, { ...rig, used: true }, 50_000)).toBeUndefined();
    expect(newPartsFor(w, c, { type: "buy_listing", listingId: 1 }, 50_000)).toBeUndefined();
    expect(newPartsFor(w, c, { ...rig, pay: "usd" }, RIG)).toBeUndefined();
    expect(taxLines(w, buyPlan(w, c, 50_000, false, NEW_TRUCK), "Sales tax")).toBeNull();
    const src = bestSource(w, c.id, "trailer", "workhorse", "van");
    const buy = trailerBuy(w, c, src, "van", "Sales tax");
    expect(buy.needFd).toBeCloseTo(42_000 * (1 + SALES + PCT), 6);
    expect(buy.lines![1]).toEqual(["New equipment tax", "2,100 FD"]);
  });

  it("reads a dealership's stock at its price, and its owner's own at the wholesale price", () => {
    const w = world(BARE);
    const owner = company(w, "Dealer");
    setCash(w, owner, 3_000_000);
    expect(applyAction(w, owner.id, { type: "buy_business", kind: "dealership", hubId: "DAL" }).ok).toBe(true);
    const b = w.businesses.find((x) => x.kind === "dealership")!;
    monthlyFactory(w);
    const buyer = company(w, "Buyer");
    expect(newPartsFor(w, buyer, { ...rig, dealershipId: b.id }, 0)).toEqual(stockParts(w, b, buyer.id, "rig", "workhorse", "van"));
    const own = newPartsFor(w, owner, { ...rig, dealershipId: b.id }, 0)!;
    expect(own.tractorFd).toBeCloseTo(140_000 * w.cfg.businesses.kinds.dealership.wholesaleShare, 6);
    const p = buyPlan(w, owner, 0, false, NEW_TRUCK, own);
    expect(p.cashNeed).toBeCloseTo(RIG * w.cfg.businesses.kinds.dealership.wholesaleShare * PCT, 6);
  });

  it("with the switch off, says and counts what it did before", () => {
    const w = world(OFF);
    const c = company(w, "Off");
    const p = buyPlan(w, c, RIG, false, NEW_TRUCK, newPartsFor(w, c, rig, RIG));
    expect(p.newTax.totalFd).toBe(0);
    expect(p.cashNeed).toBeCloseTo(RIG * (1 + SALES), 6);
    expect(p.loan!.cashNeed).toBeCloseTo(financedCashNeed(w, c, RIG, NEW_TRUCK), 6);
    expect(taxLines(w, p, "Sales tax")).toBeNull();
    const src = bestSource(w, c.id, "trailer", "workhorse", "van");
    expect(trailerBuy(w, c, src, "van", "Sales tax")).toEqual({ needFd: src.price, lines: null });
  });
});

describe("scrapping says what it earns", () => {
  it("a tractor held long enough: the day to buy by; held too short: the day it would count from", () => {
    const w = world(CREDITS);
    const c = company(w, "Scrap");
    const t = addTruck(w, c, "owned", "workhorse", "van");
    w.t += 30 * DAY;
    expect(scrapLines(w, t, 1).does).toContain(`If you scrap it on ${shortDate(84)} or later, your next new tractor can skip the 5% tax.`);
    w.t += 60 * DAY;
    expect(scrapLines(w, t, 1).does).toContain(`Your next new tractor skips the 5% tax if you buy it by ${shortDate(90 + 84)}.`);
    const tr = w.trailers[t.trailerId - 1]!;
    expect(scrapCreditLine(w, tr, "trailer")).toBe(`Your next new trailer skips the 5% tax if you buy it by ${shortDate(174)}.`);
    const off = world(OFF);
    const d = company(off, "Off");
    const u = addTruck(off, d, "owned", "workhorse", "van");
    expect(scrapLines(off, u, 1).does).toBe(CONFIRM.scrap(1, fdFull(off.cfg.assets.tractor.scrapShare * off.cfg.dealerFd.tractor.workhorse)));
    expect(scrapCreditLine(off, u, "tractor")).toBeNull();
  });
});

describe("the books and the guide", () => {
  it("the books keep it on its own line, New equipment tax", () => {
    const w = world(BARE);
    watchBooks(w);
    const c = company(w, "Books");
    expect(lineOf(w, c, "sink:new_equipment_tax", "buy:1:workhorse:van", false)).toBe("newTax");
    expect(lineOf(w, c, "sink:sales_tax", "buy:1:workhorse:van", false)).toBe("taxes");
    expect(MONTH.row.newTax).toBe("New equipment tax");
    setCash(w, c, 300_000);
    expect(applyAction(w, c.id, rig).ok).toBe(true);
    const flows = openMonth(w, c)!.flows;
    expect(-(flows.newTax ?? 0)).toBeCloseTo(9_100, 6);
    expect(-(flows.taxes ?? 0)).toBeCloseTo(RIG * SALES, 6);
  });

  it("the guide says the tax and the two ways not to owe it, its figures from the config", () => {
    const html = (cfg: EconomyConfig) => guidePages(cfg).map((p) => p.html).join("\n");
    const on = html(ON);
    expect(on).toContain("<b>New equipment tax</b> of 5% is added to every new tractor and new trailer, on top of the sales tax. Used ones don't pay it.");
    expect(on).toContain("You don't pay it on your first new truck or the trailer that comes with it.");
    expect(on).toContain("If you scrap a tractor or trailer you've had for 84 days or more, you don't pay it on the next new one you buy within 84 days either.");
    expect(html(applyLevers(ON, { "costs.newEquipmentTax.pct": 0.1, "costs.newEquipmentTax.scrapCredit.heldDays": 56 }))).toContain("you've had for 56 days or more");
    expect(html(applyLevers(ON, { "costs.newEquipmentTax.pct": 0.1 }))).toContain("<b>New equipment tax</b> of 10%");
    expect(html(BARE)).not.toContain("on your first new truck or the trailer");
    expect(on).toContain("With a purchase loan, it goes into the loan along with the price. You still pay the sales tax in cash.");
    expect(html(applyLevers(ON, { "costs.newEquipmentTax.financed": false }))).not.toContain("it goes into the loan");
    expect(html(OFF)).not.toContain("New equipment tax");
  });
});

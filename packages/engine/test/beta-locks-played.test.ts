import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import { botState, populate, restoreBotState, ruleBotHook, type BotState } from "@lanes/agents";
import {
  addTruck, bill, businessWorthFd, closedHubRefusal, companyAccount, createWorld, dayOf, decodeWorld, encodeWorld, openListings, partnerOf, purchaseLoanOn, sellableFd, siteHub, stepHour, truckValue,
  type Action, type Company, type Truck, type World,
} from "../src/index.js";
import { act, ALL, BASE, company, setCash, worn } from "./beta-locks-cast.js";

/**
 * A world played through a token launch with every switch on that keeps spend-only FD spend-only: token.launch.betaLocks,
 * businesses.ownStockBasis, equipmentFinance.purchase.loanKeepsLock and token.payment.advanceKeepsLock. Its companies buy on
 * loans before and after the launch, repay them, sell with them open, cash invoices a brokerage owes, and add upgrades, trailer
 * spaces and parking spaces to what they own.
 */
const KEYS = { ...ALL, "equipmentFinance.purchase.loanKeepsLock": true, "token.payment.advanceKeepsLock": true };
const AT = 32; // after the first month's factory run, so the dealership has stock
const DAYS = 72;
const cfg = applyLevers(withLiveLevers(), {
  ...KEYS,
  "unlockLadder.enabled": false,
  "unlockLadder.beta.enabled": false,
  "token.betaYears": AT / BASE.time.daysPerSeason,
  "token.launch.auction.trancheFd": 400_000,
});
const at = buildNetwork(hubs, cfg);
const text = (w: World): string => encodeWorld(w, botState(w));
const RIG = { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false } as const;

/** A world of stand-ins with four people's companies in it, two of them with trucks. */
function start(): World {
  const w = createWorld({ cfg, net: at, feeds: neutralFeeds, seed: 77 });
  populate(w, { freeOwnerOperators: 25, fleets: 0, brokers: 0, standIns: true } as never);
  for (const [name, fd] of [["Alder", 1_500_000], ["Birch", 6_000_000], ["Dogwood", 2_500_000], ["Elm", 2_500_000]] as const) {
    const c = company(w, name);
    setCash(w, c, fd);
    c.yard = "small";
    if (name === "Alder" || name === "Dogwood") for (const tier of ["workhorse", "highwayPro"] as const) Object.assign(addTruck(w, c, "owned", tier, "van"), worn);
  }
  return w;
}

/** What the four do at the start of a day, from the world alone, so a restored one does the same. */
function orders(w: World, done: Set<string>): void {
  const day = dayOf(w.t, cfg);
  const [alder, birch, dogwood, elm] = ["Alder", "Birch", "Dogwood", "Elm"].map((n) => w.companies.find((c) => c.name === n)!) as [Company, Company, Company, Company];
  const go = (c: Company, a: Action, what: string = a.type): void => {
    act(w, c, a);
    done.add(what);
  };
  const mine = (c: Company, onLoan: boolean): Truck | undefined =>
    w.trucksByCompany.get(c.id)!.find((t) => t.lease === "owned" && t.status === "idle" && !!purchaseLoanOn(w, t.id) === onLoan && !openListings(w).some((l) => l.truckId === t.id));
  /** Sells one of a company's idle trucks at `times` its worth. */
  const sell = (from: Company, to: Company, times: number, what: string, onLoan = false, finance = false): void => {
    const truck = mine(from, onLoan)!;
    const askFd = truckValue(w, truck) * times;
    go(from, { type: "list_truck", truckId: truck.id, askFd, floorFd: askFd, stepFd: 0.01 });
    go(to, { type: "buy_listing", listingId: openListings(w).at(-1)!.id, finance }, what);
  };
  const dealer = w.businesses.find((b) => b.kind === "dealership" && b.ownerId === birch.id);
  const loanOf = (c: Company) => w.purchaseLoans.find((l) => l.borrowerId === c.id && l.status === "active" && l.truckId !== 0)!;
  if (day === 1) {
    for (const c of [alder, birch, dogwood, elm]) go(c, { type: "pay_fee", in: "fd", file: true });
    go(birch, { type: "buy_business", kind: "dealership", hubId: "DAL" });
    go(alder, { type: "form_brokerage", name: "Alder Freight", capitalFd: 250_000 });
  }
  const brokerage = partnerOf(w, alder);
  // A load's pay every third day to two carriers, one of them hauled on a leased truck; the first cashes its invoice the day after.
  if (brokerage && day > 1 && day % 3 === 0) {
    bill(w, { payer: brokerage.id, payee: dogwood, amountFd: 6_000 + day, ref: `load:played:${day}` });
    bill(w, { payer: brokerage.id, payee: elm, amountFd: 4_000.55 + day, ref: `load:played:${day}`, leased: true });
    if (day % 2 === 0) w.ledger.post(w.t, "faucet:npc_shipper", companyAccount(brokerage.id), 11_000, "test");
  }
  if (day > 4 && day % 3 === 1) {
    const r = w.receivables.filter((x) => x.payer === brokerage!.id && x.holder === dogwood.id).at(-1);
    if (r) go(dogwood, { type: "cash_invoice", receivableId: r.id }, day > AT ? "an invoice cashed since the launch" : "an invoice cashed before it");
  }
  if (day === 20) sell(alder, elm, 1, "a loan before the launch", false, true);
  if (day === AT - 1) {
    go(dogwood, { ...RIG, finance: true }, "a loan on an order at the launch");
    go(birch, { ...RIG, dealershipId: dealer!.id });
  }
  if (day === AT) for (const c of [alder, birch, dogwood, elm]) {
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 900_000, "test");
    w.ledger.lock(companyAccount(c.id), 500_000);
    go(c, { type: "pay_fee", in: "fd", file: true });
  }
  if (day === AT + 2) {
    go(alder, { ...RIG, dealershipId: dealer!.id, finance: true }, "a loan on a dealership's rig");
    go(elm, { ...RIG, used: true, finance: true }, "a loan on a used rig");
    sell(dogwood, alder, 1, "a loan since the launch", false, true);
  }
  if (day === AT - 2 || day === AT + 5) {
    const when = day < AT ? "before the launch" : "since the launch";
    for (const item of day < AT ? (["tires"] as const) : (["apu", "aero"] as const)) go(dogwood, { type: "buy_item", item, pay: "fd", truckId: mine(dogwood, false)!.id }, `upgrades ${when}`);
    go(elm, { type: "buy_item", item: "trailerSpace", pay: "fd" }, `trailer spaces ${when}`);
    if (day < AT) go(elm, { type: "buy_business", kind: "truckStop", siteId: w.sites.find((s) => s.open && s.businessId === 0 && !closedHubRefusal(w, w.net.hubs[siteHub(w, s)]!.id))!.id });
    go(elm, { type: "add_parking", businessId: w.businesses.find((b) => b.kind === "truckStop" && b.ownerId === elm.id)!.id }, `parking spaces ${when}`);
  }
  if (day === AT + 7) {
    sell(dogwood, birch, 1.1, "an upgraded truck sold");
    const stop = w.businesses.find((b) => b.kind === "truckStop" && b.ownerId === elm.id)!;
    go(elm, { type: "list_asset_sale", kind: "business", refId: stop.id, askFd: businessWorthFd(w, stop) * 0.9 });
    go(alder, { type: "buy_asset_sale", saleId: w.assetSales.at(-1)!.id }, "a truck stop sold with its spaces");
  }
  if (day === AT + 8) sell(alder, birch, 1.3, "sold over its worth with its loan open", true);
  if (day === AT + 10) go(elm, { type: "pay_off_loan", loanId: loanOf(elm).id });
  if (day === AT + 12) {
    sell(birch, dogwood, 1, "sold on");
    sell(elm, birch, 1, "a repaid truck sold");
  }
  if (day === AT + 26) {
    const truck = mine(alder, true) ?? mine(elm, true);
    if (truck) go(truck.companyId === alder.id ? alder : elm, { type: "trade_in", truckId: truck.id, dealershipId: dealer!.id }, "traded in with its loan open");
  }
  if (day > AT && day % 4 === 0) for (const c of [alder, dogwood]) {
    const fd = Math.floor(sellableFd(w, c) / 3);
    if (fd > 100) go(c, { type: "sell_fd", fd });
  }
}

describe("every switch on, played through a launch", () => {
  it("each is off in the base config and in the live levers", () => {
    for (const x of [economyConfig, withLiveLevers()]) {
      expect(Object.values(x.token.launch.betaLocks ?? {}).some(Boolean)).toBe(false);
      expect([x.businesses.ownStockBasis, x.equipmentFinance.purchase.loanKeepsLock, x.token.payment.advanceKeepsLock]).toEqual([false, false, false]);
    }
  });

  it(`${DAYS} days: the ledger is at zero and no account holds more spend-only FD than FD each day, one seed played twice is equal, and worlds saved in the hour before the launch, in the hour after it and two weeks on restore and play on the same`, () => {
    const [a, b] = [start(), start()];
    const done = new Set<string>();
    const restored: World[] = [];
    const save = (): void => {
      const now = text(a);
      const { w, extras } = decodeWorld(now, { cfg, net: at, feeds: a.feeds });
      restoreBotState(w, extras as BotState);
      expect(text(w) === now).toBe(true);
      restored.push(w);
    };
    let advances = 0;
    for (let d = 0; d < DAYS; d++) {
      for (const w of [a, b, ...restored]) orders(w, done);
      for (let h = 0; h < 24; h++) {
        for (const w of [a, b, ...restored]) stepHour(w, ruleBotHook);
        if (d === AT - 1 && h >= 22) {
          expect(a.token.launchDay).toBe(h === 22 ? null : AT);
          save();
        }
      }
      if (d === AT + 14) {
        expect(a.purchaseLoans.some((l) => l.status === "active" && (l.lockedPaidFd ?? 0) > 0)).toBe(true);
        expect(a.receivables.some((r) => r.advanceLocked)).toBe(true);
        save();
      }
      advances += a.receivables.filter((r) => r.advanceLocked && r.dueDay === d + 2).length;
      a.ledger.assertBalanced();
      for (const [acct, bal] of a.ledger.accounts()) expect([acct, Math.round(a.ledger.locked(acct) * 100) <= Math.max(0, bal)]).toEqual([acct, true]);
      const now = text(a);
      for (const w of [b, ...restored]) expect(text(w) === now).toBe(true);
    }
    expect(restored.length).toBe(3);
    expect(advances).toBeGreaterThan(5); // each to be settled the next day
    for (const what of [
      "a loan before the launch", "a loan on an order at the launch", "a loan on a dealership's rig", "a loan on a used rig", "a loan since the launch", "an invoice cashed before it", "an invoice cashed since the launch",
      "sold over its worth with its loan open", "pay_off_loan", "sold on", "a repaid truck sold", "sell_fd", "upgrades since the launch", "trailer spaces since the launch", "parking spaces since the launch", "an upgraded truck sold", "a truck stop sold with its spaces", "traded in with its loan open",
    ]) expect([what, done.has(what)]).toEqual([what, true]);
  }, 600_000);
});

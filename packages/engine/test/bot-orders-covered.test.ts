import { afterEach, describe, expect, it, vi } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import type { Action, ActionResult, Business, Company, World } from "@lanes/engine";

/**
 * The game's own companies order a truck only when their cash covers it as the engine counts it (ruleBots.ts cashCovers):
 * every truck order they send in a world played 30 days is written down with its answer, on the live levers and with a
 * purchase loan written on what the truck is worth (equipmentFinance.purchase.loanOnValue). In both, a person's dealership
 * sells from stock and persons list trucks a little over their worth.
 */
/** What the companies' cash check asked the engine about a loan, the last time before each order: the worth it named. */
type Asked = { worthFd: number | undefined; landsWorthFd: number | undefined };
let asked: Asked | null = null;
const sent: { a: Extract<Action, { type: "buy_asset" | "buy_listing" }>; over: boolean; checked: Asked | null; worthFd: number | undefined; r: ActionResult }[] = [];
vi.mock("@lanes/engine", async (load) => {
  const engine = await load<typeof import("@lanes/engine")>();
  return {
    ...engine,
    financeBlock: (...a: Parameters<typeof engine.financeBlock>) => {
      asked = { worthFd: a[6], landsWorthFd: undefined };
      return engine.financeBlock(...a);
    },
    loanLandsFd: (...a: Parameters<typeof engine.loanLandsFd>) => {
      if (asked) asked.landsWorthFd = a[5];
      return engine.loanLandsFd(...a);
    },
    applyAction: (w: World, companyId: number, a: Action): ActionResult => {
      if (a.type !== "buy_asset" && a.type !== "buy_listing") return engine.applyAction(w, companyId, a);
      const l = a.type === "buy_listing" ? w.listings[a.listingId - 1] : undefined;
      const checked = asked;
      asked = null;
      const shop = a.type === "buy_asset" && a.dealershipId ? engine.listPrice(w, a.tractorOnly ? "tractor" : "rig", a.tier, a.trailer) : undefined;
      const worthFd = l !== undefined && l.truckId > 0 ? engine.truckValue(w, w.trucks[l.truckId - 1]!) : shop;
      const over = l !== undefined && l.truckId > 0 && l.askFd > engine.lentOnFd(w, l.askFd, engine.truckValue(w, w.trucks[l.truckId - 1]!));
      const r = engine.applyAction(w, companyId, a);
      sent.push({ a, over, checked, worthFd, r });
      return r;
    },
  };
});
const { addTruck, applyAction, companyAccount, createWorld, formCompany, openListings, stepHour, truckValue } = await import("@lanes/engine");
const { populate, ruleBotHook } = await import("@lanes/agents");
const { gameRunWorld } = await import("./game-run-world.js");

const OPEN = { "unlockLadder.enabled": false, "unlockLadder.beta.enabled": false }; // businesses from the first day
const VALUE = { "equipmentFinance.purchase.loanOnValue": true };
const person = (w: World, name: string): Company => formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });

/** A world of the game's companies played `days`, a person's dealership kept in stock and five persons' trucks listed each week. */
function play(cfg: EconomyConfig, days: number): World {
  const w = createWorld({ cfg, net: buildNetwork(hubs, cfg), feeds: neutralFeeds, seed: 20_261_230 });
  populate(w, { freeOwnerOperators: 40, fleets: 8, brokers: 6 });
  const owner = person(w, "Dealer");
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(owner.id), 3_000_000, "test");
  expect(applyAction(w, owner.id, { type: "buy_business", kind: "dealership", hubId: "DAL" })).toEqual({ ok: true });
  const b = w.businesses.find((x): x is Business => x.kind === "dealership" && x.ownerId === owner.id)!;
  b.markup = 1.04;
  // Some of the free owner-operators have saved up toward a first truck, each a little more than the one before.
  const starters = w.companies.filter((c) => !c.human && c.role === "carrier" && (w.trucksByCompany.get(c.id) ?? []).some((t) => t.lease === "npc"));
  starters.forEach((c, i) => w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 2_000 + i * 1_370.07, "test"));
  sent.length = 0;
  for (let d = 0; d < days; d++) {
    if (d % 7 === 0) {
      Object.assign(b.stock.tractor, { workhorse: 5, highwayPro: 5, flagship: 5 });
      Object.assign(b.stock.trailer, { van: 5, reefer: 5, flatbed: 5 });
      for (let i = 0; i < 5; i++) {
        const seller = person(w, `Seller ${d}-${i}`);
        const t = addTruck(w, seller, "owned", "workhorse", "van", false, { odometer: 250_000 + i * 30_000, milesSinceRebuild: 70_000, builtDay: -500 });
        const askFd = truckValue(w, t) * 1.04;
        expect(applyAction(w, seller.id, { type: "list_truck", truckId: t.id, askFd, floorFd: askFd, stepFd: 1 })).toEqual({ ok: true });
      }
      expect(openListings(w).length).toBeGreaterThan(0);
    }
    for (let h = 0; h < 24; h++) stepHour(w, ruleBotHook);
  }
  w.ledger.assertBalanced();
  return w;
}
const FOR_CASH = /not enough FD|you need [\d,]+ FD in cash|not enough FD for the down payment/;
const refusedForCash = () => sent.filter((x) => !x.r.ok && FOR_CASH.test(x.r.reason)).map((x) => [x.a, x.r]);

describe("the truck orders of the game's own companies, 30 days", () => {
  afterEach(() => void (sent.length = 0));

  it.each([
    ["on the live levers", {}],
    ["with a loan written on what the truck is worth", VALUE],
    ["with a loan written on what the truck is worth, and no used lot", { ...VALUE, "usedMarket.npcLot.enabled": false }],
  ])("%s: they buy, for cash and on loans, and no order is refused for cash", (_name, levers) => {
    const w = play(applyLevers(gameRunWorld(), { ...OPEN, ...levers }), 30);
    expect(refusedForCash()).toEqual([]);
    // Every order on a loan was checked at what its truck is worth to the lender: a listing's value, a dealership's list price.
    for (const x of sent.filter((s) => s.a.finance)) expect([x.a, x.checked?.worthFd, x.checked?.landsWorthFd]).toEqual([x.a, x.worthFd, x.worthFd]);
    expect(sent.some((x) => x.a.finance && x.a.type === "buy_listing")).toBe(true);
    const bought = sent.filter((x) => x.r.ok);
    expect(bought.filter((x) => x.a.finance).length).toBeGreaterThan(5);
    // Off the used lot for cash too; where the loan is written on the truck's worth, a listing over it on a loan; without the lot, from the dealership.
    const lot = !("usedMarket.npcLot.enabled" in levers);
    expect(bought.some((x) => x.a.type === "buy_asset" && x.a.used && !x.a.finance)).toBe(lot);
    expect(bought.some((x) => x.over && x.a.finance)).toBe("equipmentFinance.purchase.loanOnValue" in levers);
    expect(bought.some((x) => x.a.type === "buy_asset" && x.a.dealershipId && x.a.finance)).toBe(!lot);
  }, 240_000);
});

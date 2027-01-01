import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, type EconomyConfig } from "@lanes/config";
import {
  applyAction, BURN_TAGS, chargeSettlement, CIRCULAR_BURNS, clearBuyback, closeSeason, companyAccount, dailyBridge, dailyBuyback, dailyFees, dayOf, decodeWorld, encodeWorld, feeRecord,
  forfeitAirdrop, Ledger, refundSettlement, RESERVE_ACCOUNT, reserveAccount, valuation, weeklyToken, type BurnsToReserve, type Company, type LedgerEntry, type Receivable, type World,
} from "../src/index.js";
import { neutralFeeds } from "@lanes/data";
import { BASE, BURNS, cash, company, DAY, expectCapWhole, FEES, fund, launchWithBid, LIVE, net, without, world } from "./token-keys-world.js";

/** Where FD that burns goes (token.circular.burnsToReserve): destroyed, to the reserve, or to the reserve but for a buyback's. */
const SETTINGS: readonly BurnsToReserve[] = ["none", "all", "allButBuyback"];
const set = (cfg: EconomyConfig, to: BurnsToReserve): EconomyConfig => applyLevers(cfg, { [BURNS]: to });
const ok = { ok: true };

/** Every posting that burns FD, as the engine makes it: its tag, its reference, the account it leaves, and whether a buyback bought it. */
const POSTINGS: readonly (readonly [tag: string, ref: string, from: string, buyback: boolean])[] = [
  ["sink:season_close", "season:1", "co:1", false],
  ["sink:season_close", "season:1", reserveAccount(1), false],
  ["sink:buyback", "buyback:treasury", "co:pool:exchange", true],
  ["sink:buyback", "buyback:1", "co:1", true],
  ["sink:buyback", "fee:burn:1", "co:1", false],
  ["sink:buyback", "forfeit:burn:1", "co:1", false],
  ["sink:exchange_fee", "swap:fee:1", "co:bridge:1", false],
  ["sink:exchange_fee", "bridge:cancel:1", "co:bridge:1", false],
  ["sink:airdrop_forfeit", "forfeit:1", "co:1", false],
  ["sink:unstake_haircut", "unstake:1", "co:stake:1", false],
  ["sink:lock_slash", "lock:1:1", "co:stake:1", false],
  ["sink:profit_tax_burn", "tax:1", "co:1", false],
  ["sink:asset_burn", "item:yardSmall:1", "co:1", false],
  ["sink:expedite", "expedite:1", "co:1", false],
  ["sink:trade_burn", "fee:load:1", "co:1", false],
];
/** Whether a posting to a burning sink destroys its FD under a setting. */
const destroys = (to: BurnsToReserve, ref: string): boolean => to === "none" || (to === "allButBuyback" && ref.startsWith("buyback:"));

describe("the key", () => {
  it('is "none" in the base config and in the live levers', () => {
    for (const cfg of [economyConfig, LIVE] as EconomyConfig[]) expect(cfg.token.circular.burnsToReserve).toBe("none");
  });
});

describe("each posting that burns FD, alone on a ledger", () => {
  const CIRCULAR = { enabled: true, capFd: 1_000_000, shares: { reserve: 0.6, pool: 0.025, airdrop: 0.023 } };

  it("the list has every tag the ledger burns", () => {
    expect([...new Set(POSTINGS.map((p) => p[0]))].sort()).toEqual([...CIRCULAR_BURNS].sort());
  });

  for (const [tag, ref, from, buyback] of POSTINGS) {
    it(`${tag} (${ref} from ${from}): destroyed at "none"${buyback ? ' and at "allButBuyback", to the reserve at "all"' : ', to the reserve at "all" and at "allButBuyback"'}`, () => {
      for (const to of [undefined, ...SETTINGS]) {
        const l = new Ledger(true, { ...CIRCULAR, ...(to ? { burnsToReserve: to } : {}) });
        l.post(0, "faucet:npc_shipper", from, 1_000, "load:1");
        l.lock(from, 400);
        const [reserve, supply, locked] = [l.reserve(), l.supply(), l.lockedSupply()];
        const carried = l.post(1, from, tag, 300, ref);
        const gone = to === undefined || to === "none" || (buyback && to === "allButBuyback");
        expect([l.burned(), l.reserve() - reserve, l.balance(tag)]).toEqual(gone ? [300, 0, 300] : [0, 300, 0]);
        // The payer pays the same, and the flow is counted under its tag, wherever the FD goes.
        expect([supply - l.supply(), locked - l.lockedSupply(), l.totals.get(tag), l.sinkCents]).toEqual([300, carried, 30_000, 30_000]);
        expect(l.entries.at(-1)).toEqual({ t: 1, from, to: tag, amount: 300, kind: "sink", ref });
        expect(l.supply() + l.reserve() + l.allocated() + l.burned()).toBeCloseTo(l.minted(), 6);
        l.assertBalanced();
      }
    });
  }

  it("a sink that refills the reserve does so under every setting", () => {
    for (const to of SETTINGS) {
      const l = new Ledger(false, { ...CIRCULAR, burnsToReserve: to });
      l.post(0, "faucet:npc_shipper", "co:1", 1_000, "load:1");
      for (const tag of ["sink:fuel", "sink:launch_reset", "sink:profit_tax", "sink:asset_reserve"]) l.post(0, "co:1", tag, 100, "test");
      expect([l.reserve(), l.burned()]).toEqual([600_000 - 600, 0]);
    }
  });

  it("without a capped supply there is no reserve: a burn is a burn under every setting", () => {
    for (const to of SETTINGS) {
      const l = new Ledger(false, { ...CIRCULAR, enabled: false, burnsToReserve: to });
      l.post(0, "faucet:npc_shipper", "co:1", 1_000, "load:1");
      l.post(0, "co:1", "sink:trade_burn", 300, "fee:load:1");
      expect([l.burned(), l.reserve(), l.balance("sink:trade_burn")]).toEqual([300, 0, 300]);
      expect(l.unburn(0, "co:1", 100, 0, "fee:refund:receivable:1")).toBe(100);
      expect([l.burned(), l.reserve()]).toEqual([200, 0]);
      l.assertBalanced();
    }
  });

  it("the settlement fee's refund comes back from where the fee went, its spend-only part with it, and never more than was charged", () => {
    for (const to of SETTINGS) {
      const l = new Ledger(true, { ...CIRCULAR, burnsToReserve: to });
      l.post(0, "faucet:npc_shipper", "co:1", 1_000, "load:1");
      l.lock("co:1", 1_000);
      const reserve = l.reserve();
      const carried = l.post(0, "co:1", "sink:trade_burn", 300, "fee:load:1");
      expect(l.unburn(1, "co:1", 120, 120, "fee:refund:receivable:1")).toBe(120);
      expect([l.burned(), l.reserve() - reserve]).toEqual(to === "none" ? [180, 0] : [0, 180]);
      expect([carried, l.balance("co:1"), l.locked("co:1"), l.totals.get("sink:trade_burn"), l.sinkCents]).toEqual([300, 820, 820, 18_000, 18_000]);
      expect(l.unburn(2, "co:1", 500, 0, "fee:refund:receivable:2")).toBe(180);
      expect([l.burned(), l.reserve() - reserve, l.totals.get("sink:trade_burn")]).toEqual([0, 0, 0]);
      expect(l.supply() + l.reserve() + l.allocated() + l.burned()).toBeCloseTo(l.minted(), 6);
      l.assertBalanced();
    }
  });
});

describe("the engine's own orders and days, one world a setting", () => {
  const CFG = applyLevers(FEES, { "token.fees.payIn": "either", "token.profitTaxAllowanceFd": 0, "seasonClose.enabled": true, "seasonClose.burn": true, "token.circular.taxBurnShare": 0.5, "token.staking.lockDiscounts.enabled": true });

  /** A launched world with every burn in the list, but the older auction's, played through the engine once or more. */
  function play(cfg: EconomyConfig): { w: World; c: Company } {
    const w = world(cfg);
    const bot = launchWithBid(w);
    const c = company(w, "Alder", true);
    const late = company(w, "Larch", true);
    fund(w, c, 3_000_000);
    fund(w, late, 100_000);
    c.usd.wallet = 2_000;
    const act = (a: Parameters<typeof applyAction>[2]) => expect(applyAction(w, c.id, a)).toEqual(ok);
    // The catalogue's burned share, the haircut on a stake taken back at once, the slash on a lock broken.
    act({ type: "buy_item", item: "yardSmall", pay: "fd" });
    act({ type: "stake_fd", fd: 200_000 });
    act({ type: "unstake_fd", fd: 10_000, instant: true });
    act({ type: "stake_fd", fd: 20_000, months: 3 });
    act({ type: "unstake_fd", fd: 200_000, instant: true, breakLocks: true });
    // An order brought forward for its fee.
    act({ type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false });
    act({ type: "expedite_order", orderId: w.orders.find((o) => o.companyId === c.id)!.id });
    // A fee paid in FD, a withdrawal taken back, and a sale through the bridge.
    act({ type: "pay_fee", in: "fd", file: true });
    act({ type: "sell_fd", fd: 5_000 });
    act({ type: "cancel_withdrawal" });
    act({ type: "sell_fd", fd: 500 });
    w.t += 29 * DAY;
    dailyBridge(w);
    // The settlement fee, and part of it back.
    const paper: Receivable = { id: w.nextReceivableId++, payer: bot.id, payeeId: c.id, amountFd: 10_000, dueDay: 0, holder: c.id };
    expect(chargeSettlement(w, c.id, null, 10_000, "load:test", paper)).toBeCloseTo(100, 9);
    expect(refundSettlement(w, paper, 4_000)).toBeCloseTo(40, 9);
    // The profit tax's burned share, and the treasury's buyback out of the week's dollars.
    c.operating.revenueFd += 50_000;
    act({ type: "buy_fd", usd: 500 });
    weeklyToken(w);
    dailyBuyback(w);
    // A company that never paid its bills is closed, and what it held is forfeited.
    for (let d = dayOf(w.t, w.cfg); feeRecord(w, late)?.shut !== true; d++) {
      expect(d).toBeLessThan(200);
      if (feeRecord(w, c)?.dueUsd) expect(applyAction(w, c.id, { type: "pay_fee", in: "fd" })).toEqual(ok);
      w.t = (d + 1) * DAY - 1;
      dailyFees(w, d);
    }
    // The rest of an airdrop, forfeited, and the year's close, last.
    forfeitAirdrop(w, bot);
    closeSeason(w, 1, dayOf(w.t, w.cfg));
    return { w, c };
  }
  const burns = (w: World): LedgerEntry[] => w.ledger.entries.filter((e) => CIRCULAR_BURNS.has(e.to));
  const worlds = new Map(SETTINGS.map((to) => [to, play(set(CFG, to)).w]));

  it("the postings are the same under every setting, and cover every burn but the older auction's", () => {
    const [none, all, but] = SETTINGS.map((to) => worlds.get(to)!.ledger.entries);
    expect(all).toEqual(none);
    expect(but).toEqual(none);
    const kinds = new Set(burns(worlds.get("none")!).map((e) => e.ref.replace(/:?\d+(:\d+)?$/, "")));
    for (const k of ["buyback:treasury", "fee:burn", "forfeit:burn", "bridge:cancel", "swap:fee", "unstake", "lock", "tax", "item:yardSmall", "expedite", "fee:load:test", "forfeit", "season"]) expect([...kinds], k).toContain(k);
  });

  it("the burned count is what was destroyed, the rest is in the reserve, and the cap is whole", () => {
    const sum = (es: LedgerEntry[]): number => es.reduce((s, e) => s + e.amount, 0);
    const none = worlds.get("none")!;
    const total = sum(burns(none));
    const bought = sum(burns(none).filter((e) => e.ref === "buyback:treasury"));
    expect(bought).toBeGreaterThan(0);
    expect(total).toBeGreaterThan(bought);
    for (const to of SETTINGS) {
      const w = worlds.get(to)!;
      const gone = sum(burns(w).filter((e) => destroys(to, e.ref)));
      expect(w.ledger.burned(), to).toBeCloseTo(gone, 2);
      expect(w.ledger.reserve() - none.ledger.reserve(), to).toBeCloseTo(total - gone, 2);
      expect([w.ledger.supply(), w.ledger.held(), w.ledger.allocated()], to).toEqual([none.ledger.supply(), none.ledger.held(), none.ledger.allocated()]);
      // The token's total supply: the cap less what was destroyed.
      expect(valuation(w).totalSupplyFd).toBeCloseTo(w.ledger.minted() - gone, 2);
      expect(valuation(w).circulatingFd).toBeCloseTo(valuation(none).circulatingFd, 2);
      expectCapWhole(w);
    }
    expect([worlds.get("all")!.ledger.burned(), worlds.get("allButBuyback")!.ledger.burned()]).toEqual([0, Math.round(bought * 100) / 100]);
  });

  it("a day's record keeps each burn under its own tag, out of the operating sinks, wherever its FD went", () => {
    const days = SETTINGS.map((to) => {
      const w = worlds.get(to)!;
      const d = w.metrics.closeDay(w, dayOf(w.t, w.cfg), 4);
      return { sinks: d.sinkByTag, burns: d.burnByTag, close: d.burnFd };
    });
    expect([days[1], days[2]]).toEqual([days[0], days[0]]);
    expect(Object.keys(days[0]!.burns).length).toBeGreaterThan(5);
    for (const tag of Object.keys(days[0]!.sinks)) expect(BURN_TAGS.has(`sink:${tag}`)).toBe(false);
  });

  it("a config without the key gives the world the default gives, and its ledger no new field", () => {
    const w = play(without(CFG)).w;
    const dflt = play(CFG).w;
    expect(encodeWorld(w) === encodeWorld(dflt)).toBe(true);
    expect([Object.keys(dflt.ledger).includes("burnsToReserve"), Object.keys(worlds.get("all")!.ledger).includes("burnsToReserve")]).toEqual([false, true]);
  });

  it("a world saved and restored keeps its setting", () => {
    for (const to of SETTINGS) {
      const cfg = set(CFG, to);
      const w = world(cfg);
      const c = company(w, "Alder");
      fund(w, c, 10_000);
      const { w: back } = decodeWorld(encodeWorld(w), { cfg, net, feeds: neutralFeeds });
      for (const x of [w, back]) x.ledger.post(x.t, companyAccount(c.id), "sink:expedite", 100, "expedite:1");
      expect(back.ledger.burned()).toBe(to === "none" ? 100 : 0);
      expect(encodeWorld(back) === encodeWorld(w)).toBe(true);
      expectCapWhole(back);
    }
  });
});

describe("the older weekly buyback auction (buyback.enabled, before the token)", () => {
  it('its FD is a buyback\'s too: destroyed at "none" and at "allButBuyback", to the reserve at "all"', () => {
    for (const to of SETTINGS) {
      const w = world(set(applyLevers(BASE, { "token.enabled": false, "buyback.enabled": true }), to));
      const c = company(w, "Alder");
      fund(w, c, 10_000);
      const reserve = w.ledger.balance(RESERVE_ACCOUNT);
      expect(applyAction(w, c.id, { type: "offer_fd", amountFd: 4_000, minPriceUsd: 0.01 })).toEqual(ok);
      clearBuyback(w);
      expect(cash(w, c)).toBe(6_000);
      expect([w.ledger.burned(), w.ledger.reserve() - reserve]).toEqual(to === "all" ? [0, 4_000] : [4_000, 0]);
      expectCapWhole(w);
    }
  });
});

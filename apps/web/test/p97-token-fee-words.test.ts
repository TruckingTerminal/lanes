import "./seed.js";
import { h } from "preact";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import {
  allowanceFd,
  allowanceRate,
  bridgeDelayDays,
  buyFd,
  buyFeeRate,
  claimAirdropNow,
  companyAccount,
  dayOf,
  EXCHANGE_ACCOUNT,
  feeBillPay,
  feeCloseNow,
  feeClosureForfeit,
  feeComebackDay,
  feeFdFor,
  feeState,
  feeWeekBill,
  haulPot,
  launchTaxRate,
  launchToken,
  payFee,
  quoteSale,
  sellableFd,
  sellFd,
  setFeeFromCash,
  tokenLive,
  vettingBlock,
  type Load,
} from "@lanes/engine";
import { FEES } from "../src/copy-fees.js";
import { SALE } from "../src/copy-sale.js";
import { airdropSpendOnly, closeVetDays, feeView } from "../src/feeview.js";
import { fdFull } from "../src/format.js";
import { GAME_CONFIG } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { exchangeRates, saleMeetsLaunchFee } from "../src/saleview.js";
import { S } from "../src/state.js";
import { exchangeWords } from "../src/ui/FdSale.js";
import { closeFees, closeFeeSheet, closeLines, FeeSheet, noticeWords, openFees, openFeeSheet, sheetWords } from "../src/ui/FeeNotice.js";
import { FeesPage } from "../src/ui/panels/Fees.js";
import { Money } from "../src/ui/panels/Money.js";
import { at, feesConfig, feesWorld, type FeesWorld } from "./fees-a-world.js";
import { GAME_RUN } from "./gamerun.js";
import { draw, settle, withMiniDom } from "./minidom.js";

/**
 * Page batch P97: the token's and the company fees' lines, each held to the engine's own answer or the config, on the page's
 * config (the fees and the allowance on) and in a world of the game's companies (both off): the Guide's token page, the FD
 * exchange card's closing line, what a closure does to an airdrop, the owner's switch off, and how long a close counts where
 * brokers vet.
 */
const LIVE = GAME_CONFIG;
const BOTH: [string, EconomyConfig][] = [["the page's config", LIVE], ["a world of the game's companies", GAME_RUN]];
/** The airdrop paid by the week, and the airdrop paid milestone by milestone. */
const WEEKLY = { "token.airdrop.logbook.enabled": false };
const MINTED = { "token.airdrop.logbook.paidLocked": false };

const plain = (html: string): string => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/ ([.,;:)])/g, "$1");
const guide = (cfg: EconomyConfig): string => plain(guidePages(cfg).find((p) => p.id === "token")!.html);
const pct = (x: number): string => `${Math.round(x * 100)}%`;
const n = (x: number): string => Math.round(x).toLocaleString("en-US");

afterEach(() => {
  closeFeeSheet();
  closeFees();
});

/** A world whose company has hauled some Miles, with the token launched today and dollars in its pool. */
function launched(cfg: EconomyConfig, seed = 9_701): FeesWorld {
  const x = feesWorld(cfg, seed);
  if (!(x.c as FeesWorld["c"] | null)) {
    // Not every hub is open at the start of a world of people's companies: Dallas is.
    x.c = x.g.join("Mesa Lantern Freight", "oo", "DAL")!;
    for (let i = 0; i < 24; i++) x.g.stepHour();
  }
  x.c.milesTotal = 40_000;
  launchToken(x.w);
  x.w.token.poolUsd = 50_000;
  x.w.token.floorUsd = 0;
  return x;
}
/** Moves the launch back so that today is `since` days after it. */
const since = (x: FeesWorld, days: number): void => void (x.w.token.launchDay = dayOf(x.w.t, x.w.cfg) - days);
const cashFd = (x: FeesWorld): number => x.w.ledger.balance(companyAccount(x.c.id));
const give = (x: FeesWorld, fd: number): void => void x.w.ledger.post(x.w.t, "faucet:test", companyAccount(x.c.id), fd, "test:cash");

describe("the Guide's token page: the airdrop", () => {
  for (const [name, cfg] of BOTH)
    it(`${name}: all of the share at launch, its free part, what waits for the Logbook, and no early claim`, () => {
      const lb = cfg.token.airdrop.logbook;
      expect([lb.enabled, lb.paidLocked]).toEqual([true, true]);
      const x = launched(cfg);
      const a = x.c.airdrop!;
      expect(a.totalFd).toBeGreaterThan(1_000);
      // Paid whole: the free part and the spend-only part make up the share, and no week is left to wait for.
      expect(a.unlockedFd).toBeCloseTo(a.totalFd * lb.atLaunch, 1);
      expect(a.unlockedFd + a.lockedFd!).toBeCloseTo(a.totalFd, 1);
      expect(a.weeksLeft).toBe(0);
      expect(a.logbook!.deadlineDay - x.w.token.launchDay!).toBe(lb.deadlineDays);
      expect(claimAirdropNow(x.w, x.c)).toContain("you can't claim it early");
      const t = guide(cfg);
      expect(t).toContain(`${n(cfg.token.airdrop.fd)} FD, split ${pct(cfg.token.airdrop.weights.miles)} by Miles and ${pct(cfg.token.airdrop.weights.profit)} by operating profit during the beta. No company gets more than ${pct(cfg.token.airdrop.capShare)}.`);
      expect(t).toContain(`All of your share is paid into your cash at launch. You can sell ${pct(lb.atLaunch)} of it. You can only spend the rest in the game until the Logbook's milestones unlock it. Whatever is still locked and unspent ${n(lb.deadlineDays)} game days after launch is gone for good. There's no early claim.`);
      expect(t).not.toMatch(/a slice for each week|claim the rest right away/);
    }, 120_000);

  it("with the logbook off: the weekly slices and the claim of the rest at a cut, as the engine pays them", () => {
    const cfg = applyLevers(GAME_RUN, WEEKLY);
    const k = cfg.token.airdrop;
    const x = launched(cfg);
    const a = x.c.airdrop!;
    expect(a.unlockedFd).toBeCloseTo(a.totalFd * k.atLaunch, 1);
    expect(a.weeksLeft).toBe(k.unlockWeeks);
    const left = a.totalFd - a.unlockedFd;
    const was = a.unlockedFd;
    expect(claimAirdropNow(x.w, x.c)).toBe(null);
    expect((a.unlockedFd - was) / left).toBeCloseTo(1 - k.instantClaimHaircut, 6);
    const t = guide(cfg);
    expect(t).toContain(`${pct(k.atLaunch)} unlocks at launch. The rest unlocks over ${k.unlockWeeks} weeks, a slice for each week you handle at least ${k.loadsPerWeek} loads`);
    expect(t).toContain(`Or you can claim the rest right away for ${pct(1 - k.instantClaimHaircut)} of it.`);
    expect(t).not.toContain("Logbook's milestones");
  }, 120_000);

  it("with the logbook paying milestone by milestone: the free part at launch, the rest as they're reached", () => {
    const cfg = applyLevers(GAME_RUN, MINTED);
    const x = launched(cfg);
    expect(x.c.airdrop!.lockedFd).toBe(undefined);
    expect(x.w.token.airdrop.mintedFd).toBeLessThanOrEqual(x.w.token.launch!.airdropAllocatedFd * cfg.token.airdrop.logbook.atLaunch + 1);
    expect(guide(cfg)).toContain(`${pct(cfg.token.airdrop.logbook.atLaunch)} of your share is paid at launch, and the rest only as you reach the Logbook's milestones`);
  }, 120_000);
});

describe("the Guide's token page: buying and selling", () => {
  for (const [name, cfg] of BOTH)
    it(`${name}: the filing, the exchange's fee and its ceiling, the wait, and what an early or a large sale pays`, () => {
      const ex = cfg.token.exchange;
      const br = cfg.token.bridge;
      const fees = cfg.token.fees.enabled;
      const t = guide(cfg);
      const x = launched(cfg);
      expect(fees).toBe(cfg === LIVE);
      expect(ex.allowance.enabled).toBe(cfg === LIVE);

      // Buying: the launch fee's start, and the normal fee once it is over.
      expect(buyFeeRate(x.w, 0)).toBeCloseTo(ex.launchFee.startPct, 6);
      since(x, ex.launchFee.days - 1);
      expect(buyFeeRate(x.w, 0)).toBeGreaterThan(ex.buyFeePct);
      since(x, ex.launchFee.days);
      expect(buyFeeRate(x.w, 0)).toBe(ex.buyFeePct);
      expect(t).toContain(`Buy FD with dollars on the Money tab, for a ${pct(ex.buyFeePct)} fee. For the first ${ex.launchFee.days} game days after the launch, the fee is higher. It starts at ${pct(ex.launchFee.startPct)} and drops each day.`);

      // Selling: refused until the authority is filed where the fees are on, taken where they are off.
      give(x, 20_000);
      expect(sellableFd(x.w, x.c)).toBeGreaterThan(1_000);
      if (fees) {
        expect(sellFd(x.w, x.c, 100)).toContain("file your authority first");
        x.w.fees!.co[x.c.id]!.auth = true;
      }
      expect(sellFd(x.w, x.c, 100)).toBe(null);
      expect(t).toContain(`Sell unlocked FD there too${fees ? ", once you've filed your authority on the Fees page" : ""}.`);
      expect(/authority is filed|filed? your authority/i.test(t)).toBe(fees);

      // The exchange's fee: where it starts, that size and frequency raise it, and its ceiling.
      const pool = x.w.ledger.balance(EXCHANGE_ACCOUNT);
      expect(quoteSale(x.w, x.c, 0).normalRate).toBeCloseTo(ex.sellFeePct, 6);
      expect(quoteSale(x.w, x.c, pool / 50).normalRate).toBeGreaterThan(ex.sellFeePct);
      expect(quoteSale(x.w, x.c, pool * 10).normalRate).toBeCloseTo(ex.sellFeeMax, 6);
      const today = dayOf(x.w.t, x.w.cfg);
      x.c.sellDays = Array.from({ length: ex.frequency.freeSellDays + 1 }, (_, i) => today - 1 - i);
      expect(quoteSale(x.w, x.c, 0).normalRate).toBeGreaterThan(ex.sellFeePct);
      x.c.sellDays = [];
      expect(t).toContain(`The exchange's fee starts at ${pct(ex.sellFeePct)} and goes up with the size of the sale and how often you sell, to ${pct(ex.sellFeeMax)} at most. That fee is gone for good.`);

      // The wait before it clears: at the launch, and once it has come all the way down.
      since(x, 0);
      expect(bridgeDelayDays(x.w, today)).toBe(br.delayDays.start);
      since(x, br.delayDays.overDays);
      expect(bridgeDelayDays(x.w, today)).toBe(br.delayDays.end);
      expect(t).toContain(`a sale you ask for on launch day clears after ${br.delayDays.start} game days. Over the next ${n(br.delayDays.overDays)} days, the wait drops to ${br.delayDays.end}.`);
      // It outlasts the exchange's launch fee, so no sale of a company's pays that, and the page doesn't say one does.
      expect(saleMeetsLaunchFee(cfg)).toBe(false);
      for (let d = 0; d <= br.delayDays.overDays; d++) {
        since(x, d);
        expect(d + bridgeDelayDays(x.w, today)).toBeGreaterThanOrEqual(ex.launchFee.days);
      }
      expect(t).not.toContain("no sale pays less than a launch fee");
      expect(guide(applyLevers(cfg, { "token.bridge.enabled": false }))).toContain("no sale pays less than a launch fee");

      // Beyond the allowance where it is on, the early-sale tax where it isn't.
      since(x, 0);
      if (cfg === LIVE) {
        expect(allowanceFd(x.w, x.c)).toBe(0);
        since(x, ex.launchFee.days);
        const top = quoteSale(x.w, x.c, 100).penaltyRate;
        expect(allowanceRate(x.w, x.c, 100, ex.sellFeePct)).toBe(top);
        expect(t).toContain(`that fee covers FD up to your company's allowance, which you earn with the loaded miles you deliver after the launch. Any FD you sell beyond it is charged ${pct(top)}. The part that would have been the exchange's fee is gone for good, and the rest goes to the haulers' pot`);
        expect(t).not.toContain("early-sale tax");
      } else {
        expect(launchTaxRate(x.w)).toBe(ex.launchTax.startPct);
        since(x, ex.launchTax.days);
        expect(launchTaxRate(x.w)).toBe(0);
        // Bought FD pays the exchange's fee alone.
        since(x, ex.launchFee.days);
        x.c.usd.wallet = 100;
        expect(buyFd(x.w, x.c, 10)).toBe(null);
        expect(quoteSale(x.w, x.c, 1).rate).toBeCloseTo(quoteSale(x.w, x.c, 1).normalRate, 6);
        expect(t).toContain(`For ${n(ex.launchTax.days)} game days after the launch, an early-sale tax replaces that fee for as long as the tax is higher. It starts at ${pct(ex.launchTax.startPct)} and falls to ${pct(ex.sellFeePct)}. FD you bought on the exchange pays only the exchange's fee.`);
        expect(t).not.toMatch(/allowance: that|haulers' pot/);
      }
    }, 120_000);

  it("a sale beyond the allowance: the exchange's fee is burned and the rest of the charge reaches the haulers' pot", () => {
    const x = launched(applyLevers(LIVE, { "token.bridge.delayDays.start": 0, "token.bridge.delayDays.end": 0 }));
    const ex = x.w.cfg.token.exchange;
    since(x, ex.launchFee.days);
    x.w.fees!.co[x.c.id]!.auth = true;
    x.w.fees!.co[x.c.id]!.credit = 100;
    give(x, 20_000);
    const pot = haulPot(x.w).fd;
    expect(sellFd(x.w, x.c, 100)).toBe(null);
    for (let i = 0; i < 24; i++) x.g.stepHour();
    expect(x.c.withdrawals).toEqual([]);
    expect(haulPot(x.w).fd - pot).toBeCloseTo(100 * (ex.allowance.penaltyPct - ex.sellFeePct), 1);
  }, 120_000);
});

describe("the FD exchange card's closing line", () => {
  const moneyText = async (x: FeesWorld): Promise<string> => {
    S.game = x.g as never;
    S.tab = "money";
    return withMiniDom(async (root) => {
      draw(root, h(Money, null));
      await settle();
      return root.textContent;
    });
  };

  for (const [name, cfg] of BOTH)
    it(`${name}: the buy's fee today, the sale's fee, the early-sale tax where it stands, and the buyback's share`, async () => {
      const x = launched(cfg);
      const ex = cfg.token.exchange;
      // On the launch day, while its fee runs, and once it is over.
      for (const d of [0, 5, ex.launchFee.days, ex.launchTax.days]) {
        since(x, d);
        const r = exchangeRates(x.w);
        expect(r.buy).toBe(buyFeeRate(x.w, 0));
        expect(r.tax).toBe(ex.allowance.enabled ? 0 : launchTaxRate(x.w));
        expect([r.sellFrom, r.sellTo, r.buyback]).toEqual([ex.sellFeePct, ex.sellFeeMax, cfg.token.treasury.buybackShare]);
        const line = exchangeWords(x.w);
        expect(line).toContain(d < ex.launchFee.days ? SALE.exBuyLaunch(pct(r.buy), pct(ex.buyFeePct), ex.launchFee.days) : SALE.exBuy(pct(ex.buyFeePct)));
        expect(line).toContain(SALE.exSell(pct(ex.sellFeePct), pct(ex.sellFeeMax), ex.allowance.enabled, true));
        expect(line.includes("early-sale tax")).toBe(!ex.allowance.enabled && d < ex.launchTax.days);
        if (r.tax > r.sellFrom) expect(line).toContain(SALE.exTax(pct(r.tax), pct(ex.sellFeePct), ex.launchTax.days, true));
        expect(line).toContain(SALE.exBack(pct(cfg.token.treasury.buybackShare)));
        expect(await moneyText(x)).toContain(line);
      }
    }, 120_000);

  it("the exchange's own fee is burned: a sale inside the allowance leaves the pot as it was", () => {
    const x = launched(applyLevers(LIVE, { "token.bridge.enabled": false }));
    const ex = x.w.cfg.token.exchange;
    since(x, ex.launchFee.days);
    x.w.fees!.co[x.c.id]!.auth = true;
    give(x, 20_000);
    x.w.allowance ??= { odo: {}, cleared: {}, period: { start: 0, miles: 0, rate: 0 }, totals: { grantedFd: 0, usedFd: 0, penaltyFd: 0, paidFd: 0 } };
    x.w.allowance.cleared[x.c.id] = 1_000;
    const [pot, burned] = [haulPot(x.w).fd, x.w.ledger.burned()];
    const rate = quoteSale(x.w, x.c, 100).rate;
    expect(sellFd(x.w, x.c, 100)).toBe(null);
    expect(haulPot(x.w).fd).toBe(pot);
    expect(x.w.ledger.burned() - burned).toBeCloseTo(100 * rate, 1);
  }, 120_000);

  it("the rest of an airdrop is offered to claim only where it is paid by the week", async () => {
    for (const [cfg, shows] of [[LIVE, false], [GAME_RUN, false], [applyLevers(GAME_RUN, WEEKLY), true]] as const) {
      const x = launched(cfg);
      expect((await moneyText(x)).includes("Claim the rest now")).toBe(shows);
      expect(claimAirdropNow(x.w, x.c) === null).toBe(shows);
    }
  }, 120_000);
});

describe("what a closure does to an airdrop", () => {
  const shares = (x: FeesWorld): [string, string] => {
    const b = x.w.cfg.token.fees.forfeitBurnShare;
    return [pct(b), pct(1 - b)];
  };
  const screens = async (x: FeesWorld): Promise<{ sheet: string; page: string }> => {
    S.game = x.g as never;
    return withMiniDom(async (root) => {
      openFeeSheet("stopped");
      draw(root, h(FeeSheet, null));
      await settle();
      const sheet = root.textContent;
      closeFeeSheet();
      S.tab = "money";
      openFees();
      draw(root, h("div", null, h(FeesPage, null)));
      await settle();
      return { sheet, page: root.textContent };
    });
  };

  it("paid at once: what is unspent of its spend-only FD burns at the close, all of it, and none of it reaches the pot", async () => {
    const x = launched(feesConfig(true));
    at(x, "stopped");
    expect(airdropSpendOnly(x.w)).toBe(true);
    const f = feeClosureForfeit(x.w, x.c)!;
    const burn = f.carrier.airdropBurnFd;
    expect(burn).toBeGreaterThan(1_000);
    expect(f.airdropFd).toBe(0);
    const v = feeView(x.w, x.c)!;
    const lines = closeLines(v);
    expect(lines).toContain(FEES.closeAirdropBurn(fdFull(burn)));
    expect(lines).toContain(FEES.closeForfeit(...shares(x), true));
    expect(lines.join(" ")).not.toMatch(/never be paid|never paid/);
    expect(sheetWords(v, x.c.name, false).folds.find((d) => d.title === FEES.foldClose)!.lines).toEqual(expect.arrayContaining(lines));
    // The band holds to the price and the closing day.
    expect(noticeWords(v, x.c.name).lines.join(" ")).not.toMatch(/airdrop/i);
    const { sheet, page } = await screens(x);
    for (const t of [sheet, page]) {
      expect(t).toContain(FEES.closeAirdropBurn(fdFull(burn)));
      expect(t).not.toContain("the rest of any airdrop too");
    }
    const k = x.w.cfg.token.fees;
    expect(page).toContain(FEES.stepClose(k.weekDays, k.liquidateAfterWeeks, ...shares(x), true));
    // The engine: the close itself burns that much of its cash, and the pot has none of it.
    const [cash, pot, burned] = [cashFd(x), haulPot(x.w).fd, x.w.token.airdrop.forfeitedFd];
    expect(feeCloseNow(x.w, x.c)).toBe(null);
    expect(x.w.token.airdrop.forfeitedFd - burned).toBeCloseTo(burn, 2);
    expect(cash - cashFd(x)).toBeCloseTo(burn, 0);
    expect(haulPot(x.w).fd).toBe(pot);
  }, 120_000);

  it("paid by the week: the rest is never paid, and nothing of it burns", async () => {
    const x = launched(applyLevers(feesConfig(true), WEEKLY));
    at(x, "stopped");
    expect(airdropSpendOnly(x.w)).toBe(false);
    const f = feeClosureForfeit(x.w, x.c)!;
    expect(f.carrier.airdropBurnFd).toBe(0);
    expect(f.airdropFd).toBeGreaterThan(1_000);
    const lines = closeLines(feeView(x.w, x.c)!);
    expect(lines).toContain(FEES.closeAirdrop(fdFull(f.airdropFd)));
    expect(lines).toContain(FEES.closeForfeit(...shares(x), false));
    expect(lines.join(" ")).not.toContain("spend but not sell yet");
    const { sheet, page } = await screens(x);
    for (const t of [sheet, page]) expect(t).toContain(FEES.closeAirdrop(fdFull(f.airdropFd)));
    const minted = x.w.token.airdrop.mintedFd;
    expect(feeCloseNow(x.w, x.c)).toBe(null);
    expect(x.w.token.airdrop.mintedFd).toBe(minted);
    expect(claimAirdropNow(x.w, x.c)).toBe("nothing left to claim");
  }, 120_000);
});

describe("the owner's switch off", () => {
  let x: FeesWorld;
  beforeAll(() => {
    x = feesWorld(feesConfig(true), 9_702);
  }, 120_000);

  it("both lines say a bill credit doesn't cover stops the company at its midnight, and that paying ahead is the only way on", () => {
    for (const s of [FEES.cashWhyOff, FEES.cashOff]) {
      expect(s).toContain("a bill your credit doesn't cover goes unpaid at midnight when it's due, and the company stops right away until you press Pay.");
      expect(s).toContain("You can't pay anything on the bill before that midnight, so the only way to keep running is to pay enough ahead before then to cover it.");
    }
  });

  it("the engine does it: nothing to pay the day before, stopped at the midnight with the cash there, and running on with a week ahead", () => {
    const { w, c, g } = x;
    const r = w.fees!.co[c.id]!;
    const midnight = (): void => {
      const d = dayOf(w.t, w.cfg);
      while (dayOf(w.t, w.cfg) === d) g.stepHour();
    };
    give(x, 50_000);
    expect(setFeeFromCash(w, c, false)).toBe(null);
    r.next = dayOf(w.t, w.cfg) + 1;
    expect(payFee(w, c, "fd")).toBe("nothing is due");
    expect(feeState(w, c)).not.toBe("due");
    const bill = feeWeekBill(w, c)!.peak.usd;
    expect(cashFd(x)).toBeGreaterThan(feeFdFor(w, bill));
    midnight();
    expect(r.dueUsd).toBeCloseTo(bill, 2);
    expect(feeView(w, c)!.state).toBe("stopped");
    midnight();
    expect(feeView(w, c)!.state).toBe("stopped");
    // The press takes the company's FD first, and ends the stop at once.
    expect(feeBillPay(w, c, "fd")!.fromWalletUsd).toBe(0);
    expect(payFee(w, c, "fd")).toBe(null);
    expect(feeView(w, c)!.state).not.toBe("stopped");
    // A week ahead before the bill, and the midnight passes with nothing due.
    expect(payFee(w, c, "fd", false, 1)).toBe(null);
    r.next = dayOf(w.t, w.cfg) + 1;
    midnight();
    expect(r.dueUsd).toBe(0);
    expect(feeView(w, c)!.state).not.toBe("stopped");
  }, 120_000);
});

describe("the step on coming back", () => {
  it("names the days a close counts where brokers vet, as the engine's vetting reads them", async () => {
    const x = feesWorld(feesConfig(true), 9_703);
    const { w, c } = x;
    expect(tokenLive(w)).toBe(false);
    const v = w.cfg.fraud.vetting;
    const vet = closeVetDays(w);
    expect(vet).toEqual({ newDays: v.standard.minAuthorityDays, revokedDays: v.strict.revokedLookbackDays });
    const line = FEES.stepBack(w.cfg.insolvency.restartAfterDays + 1, w.cfg.token.fees.includedTrucks, 365, vet);
    expect(line).toContain(`Its authority's age starts over, so brokers who vet turn the company down for its first ${v.standard.minAuthorityDays} game days back. Brokers who vet strictly turn it down for at least ${v.strict.revokedLookbackDays} game days after the close`);

    const day = (): number => dayOf(w.t, w.cfg);
    c.authority.since = day() - 400; // an old authority before the close
    expect(feeCloseNow(w, c)).toBe(null);
    const closed = c.authority.lastRevokedDay!;
    expect(closed).toBe(c.liquidatingSince);
    for (let i = 0; i < (w.cfg.insolvency.restartAfterDays + 3) * 24 && !feeComebackDay(w, c)!.now; i++) x.g.stepHour();
    expect(feeComebackDay(w, c)!.now).toBe(true);
    c.usd.wallet = 1_000;
    expect(payFee(w, c, "fd")).toBe(null);
    const back = day();
    expect(c.authority.since).toBe(back);
    // Its record since: enough loads, nothing against it.
    c.delivered = v.strict.minDelivered;
    const t = w.t;
    const block = (tier: 1 | 2, on: number): string | null => {
      w.t = on * w.cfg.time.gameMinutesPerDay;
      return vettingBlock(w, c, { vet: tier } as Load);
    };
    try {
      expect(block(1, back + vet.newDays - 1)).not.toBe(null);
      expect(block(1, back + vet.newDays)).toBe(null);
      expect(block(2, closed + vet.revokedDays - 1)).toBe("a revoked authority on record");
      expect(block(2, closed + vet.revokedDays)).toBe(null);
    } finally {
      w.t = t;
    }
    await withMiniDom(async (root) => {
      S.game = x.g as never;
      S.tab = "money";
      openFees();
      draw(root, h("div", null, h(FeesPage, null)));
      await settle();
      expect(root.textContent).toContain(`for at least ${v.strict.revokedLookbackDays} game days after the close`);
    });
  }, 180_000);
});

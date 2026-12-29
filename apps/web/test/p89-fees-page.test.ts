import "./seed.js";
import { readFileSync } from "node:fs";
import { h } from "preact";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { companyAccount, depositReserve, feeBillPay, feeCloseNow, feeClosureForfeit, feeComebackDay, feeComebackPay, feeCreditCover, feeMoneyFrom, feeNextDraw, feeWeekBill, feeWindUpFunds, PERMANENT_BAR, reserveAccount, stakeAccount, type Action, type Company, type GameEvent, type World } from "@lanes/engine";
import { FEES, PAID_CASH, PAID_HOW } from "../src/copy-fees.js";
import { perFd, SALE } from "../src/copy-sale.js";
import { paidOnDelivery } from "../src/figures.js";
import { attentionItems, needs } from "../src/logic.js";
import { dueMilestone } from "../src/milestones.js";
import { reserveDebtLine, reserveNeed } from "../src/reserveui.js";
import { saleShut } from "../src/saleview.js";
import { Btn, feeShutFor } from "../src/ui/bits.js";
import { FdSale } from "../src/ui/FdSale.js";
import { Money } from "../src/ui/panels/Money.js";
import { weekdayDate } from "../src/format.js";
import { airdropSpendOnly, backPay, billCovered, billPay, brokerageAt, closeVetDays, coverWords, fdc, fdPay, feeRefusal, feeView, feeWordsGone, moneySources, needsMoney, noticeState, oldSafetyDays, REVOKED_OPEN, usdc, waitWords, WIND_UP_SHUT, windingHolds, windUpRefuses } from "../src/feeview.js";
import { DISPATCHER, GUIDE_LABEL, NOW } from "../src/copy.js";
import { HELP } from "../src/helplines.js";
import { saysWhy } from "../src/helptip.js";
import { nextAction } from "../src/nextstep.js";
import { SCREEN_NOTES } from "../src/help/screens.js";
import { feed, S } from "../src/state.js";
import { closedLine, closeFees, closeFeeSheet, closeLines, feeFromCashLine, feeInWindUpLine, FeeNotice, FeeSheet, FeeShutLine, feesPageOpen, MoneyFrom, noticeWords, openFees, openFeeSheet, partFor, sheetWords, shortLine, watchFees, windUpLine } from "../src/ui/FeeNotice.js";
import { FeeCard } from "../src/ui/FeeCard.js";
import { askWhatNow, WhatNowAnswer, whatNowWords } from "../src/ui/WhatNow.js";
import { DispatcherCard } from "../src/ui/panels/Dispatcher.js";
import { FeesPage } from "../src/ui/panels/Fees.js";
import { at, feesConfig, feesWorld, type FeesWorld } from "./fees-a-world.js";
import { faults } from "./helpguard.js";
import { all, draw, type MiniEl, press, settle, withMiniDom } from "./minidom.js";

/**
 * Bills taken from the company's cash (token.fees.dueFromCash) on the fee screens: what the next bill takes, from where,
 * and whether it is covered; the owner's switch; what midnight takes while a bill is unpaid, if the cash covers it after the day's costs; the pay button's split and its
 * ask; the way back and what stays owed; what a closure would take, as a range; where money can come from; the feed's
 * line; a wind-up with a bill due; and what the token's launch ends. Every figure is held to the engine's getter.
 */

let x: FeesWorld;
beforeAll(() => {
  const cfg = feesConfig(true);
  x = feesWorld({ ...cfg, brokerage: { ...cfg.brokerage, enabled: true } } as EconomyConfig, 8_901, 24);
}, 300_000);
afterEach(() => {
  closeFeeSheet();
  closeFees();
  at(x, "calm");
  switchTo(true);
  x.w.token.launchDay = null;
  S.game = x.g as never;
  S.tab = "fleet";
});

const byKey = (root: MiniEl, key: string): MiniEl[] => all(root).filter((e) => e.getAttribute("data-help") === key);
const cash = (w: World, c: Company) => w.ledger.balance(companyAccount(c.id));
/** Sets a company's cash to `fd`, from the faucet or into a sink. */
function cashTo(fd: number, c: Company = x.c): void {
  const now = cash(x.w, c);
  if (fd > now) x.w.ledger.post(x.w.t, "faucet:test", companyAccount(c.id), fd - now, "test:cash");
  else if (fd < now) x.w.ledger.post(x.w.t, companyAccount(c.id), "sink:test", now - fd, "test:cash");
}
/** The owner's switch, straight on the fee account. */
function switchTo(on: boolean): void {
  const r = x.w.fees!.co[x.c.id]!;
  if (on) delete r.cashOff;
  else r.cashOff = true;
}
const view = () => feeView(x.w, x.c)!;
const draws = () => feeNextDraw(x.w, x.c)!;
const show = async (root: MiniEl, part: unknown): Promise<string> => {
  draw(root, h("div", null, h(part as never, null)));
  await settle();
  return root.textContent;
};
const page = async (root: MiniEl): Promise<string> => {
  S.tab = "money";
  openFees();
  return show(root, FeesPage);
};
const lastAct = () => x.g.log.acts.at(-1)?.[1];
const refusedFor = (e: MiniEl) => (e.getAttribute("aria-disabled") === "true" ? e.getAttribute("data-help-shut") : null);

describe("the next bill, taken from the company's cash", () => {
  it("covered: the band says what it takes and that the cash covers it, and nothing of a stop", async () => {
    cashTo(5_000);
    for (const s of ["coming", "dueSoon"] as const) {
      at(x, s);
      const d = draws();
      expect(d).toMatchObject({ covered: true, on: true });
      await withMiniDom(async (root) => {
        const t = await show(root, FeeNotice);
        expect(t).toContain(FEES.takesCash(fdc(d.fromCashFd)));
        expect(t).toContain(FEES.coveredNow);
        expect(t).not.toMatch(/stop taking|take (no )?new loads|FD short/);
        expect(t).not.toContain(PAID_HOW);
        expect(byKey(root, "fees.payWeek").length).toBe(1);
      });
      expect(partFor(view())).toBe("ahead");
      expect(needsMoney(view())).toBe(false);
    }
  });

  it("not covered: how much is missing, all or nothing, and the places money can come from on the page", async () => {
    at(x, "coming");
    cashTo(120.4);
    const d = draws();
    expect(d.covered).toBe(false);
    const short = fdPay(d.lacksFd);
    expect(fdPay(view().lacksFd)).toBe(short);
    const line = shortLine(view());
    expect(line.startsWith(FEES.shortNow(short).split(" There's still time")[0]!)).toBe(true);
    await withMiniDom(async (root) => {
      expect(await show(root, FeeNotice)).toContain(line);
      expect(partFor(view())).toBe("money");
      const t = await page(root);
      expect(t).toContain(FEES.fromHead);
      expect(t).toContain(line);
      expect(faults(root)).toEqual([]);
    });
  });

  it("credit pays its part first, and the rest comes from cash", async () => {
    at(x, "coming", { credit: 2 });
    cashTo(5_000);
    const d = draws();
    expect(d.fromCreditUsd).toBe(2);
    await withMiniDom(async (root) => {
      const line = FEES.takesBoth(usdc(d.fromCreditUsd), usdc(d.fromCashUsd), fdc(d.fromCashFd));
      expect(await show(root, FeeNotice)).toContain(line);
      expect(await page(root)).toContain(line);
      expect(await show(root, FeeCard)).toContain(line);
    });
  });

  it("far off, the page says it without alarm, and the card says how a bill is paid", async () => {
    at(x, "calm");
    cashTo(10);
    await withMiniDom(async (root) => {
      const t = await page(root);
      expect(t).toContain(FEES.shortFar(fdPay(view().lacksFd)));
      expect(t).not.toContain(FEES.fromHead);
      expect(await show(root, FeeCard)).toContain(PAID_CASH);
    });
  });

  it("once the token trades, a bill still to come reads about; what a press takes now doesn't", () => {
    at(x, "coming");
    cashTo(5_000);
    expect(noticeWords(view(), x.c.name).lines[0]).not.toContain("about");
    x.w.token.launchDay = 0;
    expect(view().live).toBe(true);
    expect(noticeWords(view(), x.c.name).lines[0]).toContain(`about ${fdc(draws().fromCashFd)} FD`);
    at(x, "stopped");
    const lines = noticeWords(view(), x.c.name).lines;
    expect(lines).toContain(FEES.stoppedCost(usdc(view().next!.usd), fdc(view().next!.fd)));
    expect(sheetWords(view(), x.c.name, false).then.join(" ")).toContain(`about ${fdc(draws().tonight!.fd)} FD`);
  });
});

describe("the owner's switch", () => {
  it("switches bills from cash off and on by its own order, says what it does and why, and moves no money", async () => {
    at(x, "coming");
    cashTo(5_000);
    await withMiniDom(async (root) => {
      let t = await page(root);
      expect(t).toContain(FEES.cashOn);
      expect(t).toContain(FEES.cashWhyOff);
      const sw = () => all(root).find((e) => e.getAttribute("role") === "switch")!;
      expect(sw().getAttribute("aria-checked")).toBe("true");
      (sw() as unknown as { checked: boolean }).checked = false;
      press(sw(), "change");
      await settle();
      expect(lastAct()).toEqual({ type: "set_fee_from_cash", on: false });
      expect(cash(x.w, x.c)).toBeCloseTo(5_000, 6);
      t = await page(root);
      expect(t).toContain(FEES.cashOff);
      expect(t).toContain(FEES.cashOffNext);
      expect(t).not.toContain(FEES.coveredNow);
      expect(faults(root)).toEqual([]);
      // The band then reads as a bill that waits for a press.
      expect(await show(root, FeeNotice)).toContain(PAID_HOW);
      expect(billCovered(view())).toBe(false);
      expect(needsMoney(view())).toBe(false);
      await page(root);
      (sw() as unknown as { checked: boolean }).checked = true;
      press(sw(), "change");
      await settle();
      expect(lastAct()).toEqual({ type: "set_fee_from_cash", on: true });
      expect(draws().on).toBe(true);
    });
  });

  it("is taken while stopped, and says it takes effect at the coming midnight; none once closed", async () => {
    at(x, "stopped");
    cashTo(5_000);
    switchTo(false);
    await withMiniDom(async (root) => {
      const t = await page(root);
      expect(t).toContain(FEES.cashOffStopped);
      expect(t).not.toMatch(/company's cash at midnight|first midnight/);
      const sw = all(root).find((e) => e.getAttribute("role") === "switch")!;
      expect(sw.getAttribute("aria-disabled")).toBeNull();
      expect(x.g.act({ type: "set_fee_from_cash", on: true })).toMatchObject({ ok: true });
      at(x, "closed");
      expect(await page(root)).not.toContain(FEES.cashHead);
      expect(x.g.act({ type: "set_fee_from_cash", on: false }).ok).toBe(false);
    });
  });

  it("isn't drawn where fees are paid in dollars alone, or bills are never taken from cash", async () => {
    at(x, "calm");
    const k = x.w.cfg.token.fees as { payIn: string; dueFromCash: boolean };
    const was = { ...k };
    try {
      for (const o of [{ payIn: "usd" }, { dueFromCash: false }]) {
        Object.assign(k, was, o);
        expect(view().draw).toBeNull();
        await withMiniDom(async (root) => expect(await page(root)).not.toContain(FEES.cashHead));
      }
    } finally {
      Object.assign(k, was);
    }
  });
});

describe("stopped, with bills taken from cash", () => {
  it("the sheet, the page and the card say what midnight takes where the cash covers it", async () => {
    at(x, "stopped");
    cashTo(5_000);
    const n = draws().tonight!;
    expect(n.covered).toBe(true);
    await withMiniDom(async (root) => {
      const line = FEES.tonightCovered(fdc(n.fd));
      expect(line).toMatch(/^If you pay it now, the stop ends right away\..*only if the cash still covers it after today's costs\.$/);
      openFeeSheet("stopped");
      expect(await show(root, FeeSheet)).toContain(line);
      closeFeeSheet();
      expect(await page(root)).toContain(line);
      expect(await show(root, FeeCard)).toContain(FEES.cardStoppedTonight);
    });
  });

  it("or how much is missing of the engine's own figure", async () => {
    at(x, "stopped");
    cashTo(33.3);
    const n = draws().tonight!;
    expect(n.covered).toBe(false);
    const line = FEES.tonightShort(fdPay(n.fd), fdPay(n.lacksFd));
    await withMiniDom(async (root) => {
      openFeeSheet("stopped");
      expect(await show(root, FeeSheet)).toContain(line);
      closeFeeSheet();
      expect(await page(root)).toContain(line);
      expect(await show(root, FeeCard)).toContain(FEES.cardStoppedShort(fdPay(n.lacksFd)));
    });
  });
});

describe("paying a bill due", () => {
  it("in FD where the cash covers it: the button, and an ask that says so", async () => {
    at(x, "stopped");
    cashTo(5_000);
    const p = billPay(x.w, view(), "fd")!;
    const e = feeBillPay(x.w, x.c, "fd")!;
    expect(p).toEqual({ usd: e.usd, fd: e.fd, fromFd: e.fromFd, fromBroFd: 0, fromUsd: 0, why: null });
    await withMiniDom(async (root) => {
      await show(root, FeeNotice);
      const b = byKey(root, "fees.payNow")[0]!;
      expect(b.textContent).toBe(FEES.payNow(usdc(e.usd), fdc(e.fd)));
      const n = x.g.log.acts.length;
      press(b);
      await settle();
      expect(x.g.log.acts.length, "nothing is paid by the first press").toBe(n);
      expect(root.textContent).toContain(FEES.payAsk(usdc(e.usd), FEES.payFromFd(fdc(e.fromFd))));
    });
  });

  it("partly from the wallet where the FD is short: the button and the ask name both parts, and the engine takes just that", async () => {
    at(x, "stopped");
    cashTo(120);
    const wallet = x.c.usd.wallet;
    x.c.usd.wallet = 50;
    try {
      const e = feeBillPay(x.w, x.c, "fd")!;
      expect(e.fromWalletUsd).toBeGreaterThan(0);
      await withMiniDom(async (root) => {
        await page(root);
        const b = byKey(root, "fees.payNow")[0]!;
        expect(b.textContent).toBe(FEES.payNowBoth(usdc(e.usd), fdc(e.fromFd), usdc(e.fromWalletUsd)));
        press(b);
        await settle();
        expect(root.textContent).toContain(FEES.payFromBoth(fdc(e.fromFd), usdc(e.fromWalletUsd), perFd(view().priceUsd)));
        press(byKey(root, "twotap.go")[0]!);
        await settle();
      });
      expect(lastAct()).toEqual({ type: "pay_fee", in: "fd" });
      expect(50 - x.c.usd.wallet).toBeCloseTo(e.fromWalletUsd, 6);
      expect(cash(x.w, x.c)).toBeCloseTo(120 - e.fromFd, 6);
      expect(noticeState(x.w, x.c)).toBe("calm");
    } finally {
      x.c.usd.wallet = wallet;
    }
  });

  it("with neither enough: shut with what it has, where money can come from, and what the next bill and the way back mean", async () => {
    at(x, "stopped");
    cashTo(20);
    const wallet = x.c.usd.wallet;
    x.c.usd.wallet = 0;
    try {
      const why = FEES.shortBoth(usdc(feeBillPay(x.w, x.c, "fd")!.usd), fdPay(feeBillPay(x.w, x.c, "fd")!.fd), fdPay(20), usdc(0));
      await withMiniDom(async (root) => {
        await show(root, FeeNotice);
        expect(refusedFor(byKey(root, "fees.payNow")[0]!)).toBe(why);
        openFeeSheet("stopped");
        for (const t of [await show(root, FeeSheet), await page(root)]) {
          expect(t).toContain(why);
          expect(t).toContain(FEES.payShort);
          expect(t).toContain(FEES.fromHead);
          expect(t).toContain("the company closes at the start of");
          expect(t).toContain(FEES.closeTakes);
        }
        expect(moneySources(x.w, x.c).some((s) => s.key === "buy")).toBe(false);
      });
    } finally {
      x.c.usd.wallet = wallet;
    }
  });
});

describe("the way back", () => {
  it("reads feeComebackPay before and after the token's launch alike", () => {
    at(x, "closed");
    cashTo(120);
    for (const live of [null, 0]) {
      x.w.token.launchDay = live;
      const e = feeComebackPay(x.w, x.c, "fd")!;
      expect(backPay(x.w, view(), "fd")).toMatchObject({ usd: e.usd, fd: e.fd, fromFd: e.fromFd, fromUsd: e.fromWalletUsd });
      expect(backPay(x.w, view(), "fd")!.why === null).toBe(e.now);
    }
  });

  it("the band's Come back opens the ask on the page that is open already", async () => {
    at(x, "closed");
    cashTo(5_000);
    await withMiniDom(async (root) => {
      S.tab = "money";
      openFees();
      draw(root, h("div", null, h(FeeNotice, null), h(FeesPage, null)));
      await settle();
      expect(byKey(root, "twotap.go")).toEqual([]);
      press(byKey(root, "fees.comeBack")[0]!);
      await settle();
      expect(byKey(root, "twotap.go").length).toBe(1);
      expect(root.textContent).toContain(FEES.backAskOwes([]));
    });
  });

  it("shut, it says what the company and the wallet have, and that it stays open", async () => {
    at(x, "closed");
    cashTo(0);
    const wallet = x.c.usd.wallet;
    x.c.usd.wallet = 0;
    try {
      await withMiniDom(async (root) => {
        const t = await page(root);
        expect(refusedFor(byKey(root, "fees.comeBack")[0]!)).toBe(FEES.shortBoth(usdc(feeComebackPay(x.w, x.c, "fd")!.usd), fdPay(feeComebackPay(x.w, x.c, "fd")!.fd), "0", usdc(0)));
        expect(t).toContain(FEES.backStays(null));
      });
    } finally {
      x.c.usd.wallet = wallet;
    }
  });

  it("says before it is paid what the company still owes, with the figures", async () => {
    at(x, "closed");
    cashTo(-250);
    x.c.judgmentFd = 90;
    try {
      await withMiniDom(async (root) => {
        const t = await page(root);
        expect(t).toContain(FEES.backOwes(fdc(250)));
        expect(t).toContain(FEES.backJudgment(fdc(90)));
        press(byKey(root, "fees.comeBack")[0]!);
        await settle();
        expect(root.textContent).toContain(FEES.backAskOwes([FEES.backAskDebt(fdc(250)), FEES.backAskJudgment(fdc(90))]));
        expect(byKey(root, "fees.fromBuy")).toEqual([]);
      });
    } finally {
      x.c.judgmentFd = 0;
      cashTo(5_000);
    }
  });
});

describe("what a closure would take", () => {
  it("is the engine's range with the fleet, never the figure without it; its two shares are the config's", async () => {
    at(x, "stopped");
    cashTo(3_000);
    const f = feeClosureForfeit(x.w, x.c)!;
    const share = x.w.cfg.token.fees.forfeitBurnShare;
    await withMiniDom(async (root) => {
      const t = await page(root);
      const fleet = f.carrier.fleet.trucks + f.carrier.fleet.trailers + f.carrier.fleet.onOrder > 0;
      expect(t).toContain(FEES.closeWould(fdc(f.withFleetFd.scrapFd), fdc(f.withFleetFd.firstPriceFd), fleet));
      expect(t).toContain(FEES.closeForfeit(`${share * 100}%`, `${(1 - share) * 100}%`, airdropSpendOnly(x.w)));
    });
  });

  it("with a truck of its own it reads from scrapped to sold at its first price", () => {
    expect(FEES.closeWould("1,000", "9,000", true)).toContain("between 1,000 and 9,000 FD");
    expect(FEES.closeWould("3,000", "3,000", false)).toContain("3,000 FD in all.");
    expect(FEES.closeWould("0", "0", false)).toContain("nothing would be left over");
    at(x, "stopped");
    cashTo(3_000);
    const t = x.w.trucksByCompany.get(x.c.id)![0]!;
    const was = { lease: t.lease, locked: t.lockedBasisFd };
    t.lease = "owned";
    try {
      const f = feeClosureForfeit(x.w, x.c)!;
      expect(f.withFleetFd.firstPriceFd).toBeGreaterThan(f.withFleetFd.scrapFd);
      expect(closeLines(view()).join(" ")).toContain(`between ${fdc(f.withFleetFd.scrapFd)} and ${fdc(f.withFleetFd.firstPriceFd)} FD`);
    } finally {
      t.lease = was.lease;
    }
  });

  it("names what is kept back for the paper it owes", () => {
    at(x, "stopped");
    cashTo(3_000);
    x.w.receivables.push({ id: 987_654, payer: x.c.id, payeeId: 1, holder: 1, amountFd: 700, dueDay: 9_999 } as never);
    try {
      const f = feeClosureForfeit(x.w, x.c)!;
      expect(f.keptFd).toBe(700);
      expect(closeLines(view())).toContain(FEES.closeKept(fdc(700)));
    } finally {
      x.w.receivables.pop();
    }
  });
});

describe("where the money can come from", () => {
  it("rows for the stake, what is on its way from it, Equipment Finance and the airdrop, each as the engine reads it", async () => {
    at(x, "stopped");
    cashTo(4_000);
    const { w, c } = x;
    w.ledger.post(w.t, companyAccount(c.id), stakeAccount(c.id), 1_500, "test:stake");
    c.stakedFd = 1_500;
    const m = feeMoneyFrom(w, c)!;
    expect(m.stake.fd).toBe(1_500);
    try {
      await withMiniDom(async (root) => {
        const t = await show(root, MoneyFrom);
        expect(t).toContain(`${fdc(m.stake.nowFd)} FD arrives right away`);
        expect(byKey(root, "fees.fromStake").length).toBe(1);
        expect(faults(root)).toEqual([]);
      });
      expect(x.g.act({ type: "unstake_fd", fd: 1_500, instant: false })).toMatchObject({ ok: true });
      const coming = feeMoneyFrom(w, c)!.stakeComing!;
      expect(moneySources(w, c).find((s) => s.key === "stakeComing")).toMatchObject({ fd: coming.fd, day: coming.day });
      await withMiniDom(async (root) => expect(await show(root, MoneyFrom)).toContain(weekdayDate(coming.day)));
    } finally {
      const left = w.ledger.balance(stakeAccount(c.id));
      if (left > 0) w.ledger.post(w.t, stakeAccount(c.id), companyAccount(c.id), left, "test:stake");
      c.stakedFd = 0;
    }
  });

  it("covered already: the lead says so, and points below only where a place is listed", async () => {
    at(x, "stopped");
    cashTo(5_000);
    const rows = moneySources(x.w, x.c).length > 0;
    await withMiniDom(async (root) => expect(await show(root, MoneyFrom)).toContain(FEES.fromCovered(rows)));
    expect(FEES.fromCovered(false)).not.toContain("below");
  });

  it("a place with no screen of its own is said without a button; an airdrop that queues names no day", () => {
    expect(FEES.fromFinance("100")).toContain("no button for it yet");
    expect(FEES.fromPool("100", "as Fri begins")).toContain("no button for it yet");
    expect(FEES.fromAirdropQueued("100", "50%")).toContain("wait in line");
  });

  it("none once closed, none while wound up, and no buying of FD for a bill already due", () => {
    x.w.token.launchDay = 0;
    at(x, "stopped");
    expect(moneySources(x.w, x.c).some((s) => s.key === "buy")).toBe(false);
    at(x, "closed");
    expect(moneySources(x.w, x.c)).toEqual([]);
    at(x, "stopped");
    x.c.liquidatingSince = 0;
    expect(moneySources(x.w, x.c)).toEqual([]);
  });
});

describe("the feed's line for a bill taken from cash", () => {
  const day = () => Math.floor(x.w.t / x.w.cfg.time.gameMinutesPerDay);
  const ev = (o: Partial<Extract<GameEvent, { kind: "feePaidFromCash" }>>) => ({ kind: "feePaidFromCash" as const, companyId: x.c.id, dueDay: day(), weeks: 1, usd: 5, creditUsd: 0, fd: 500, priceUsd: 0.01, ...o });
  it("on its day: the dollars and the FD, with what credit paid", () => {
    expect(feeFromCashLine(x.w, ev({}))).toBe(FEES.feedFromCash(usdc(5), fdc(500), null));
    expect(feeFromCashLine(x.w, ev({ usd: 3, creditUsd: 2, fd: 300 }))).toBe(FEES.feedFromCash(usdc(3), fdc(300), usdc(2)));
  });
  it("during a stop: the day the bill fell due, and how many weeks", () => {
    const one = feeFromCashLine(x.w, ev({ dueDay: day() - 1 }));
    expect(one).toBe(FEES.feedFromCashLate(1, weekdayDate(day() - 1), usdc(5), fdc(500)));
    expect(one).toContain(weekdayDate(day() - 1));
    expect(feeFromCashLine(x.w, ev({ dueDay: day() - 1, weeks: 2, usd: 10, fd: 1_000 }))).toContain("The 2 weekly fees");
  });
  it("in a world run on: the bill falls due, is taken at midnight, and the stop ends by itself once the cash is there", () => {
    const seen: GameEvent[] = [];
    const was = x.w.listener;
    x.w.listener = (e) => {
      if (e.kind === "feePaidFromCash") seen.push(e);
      was?.(e);
    };
    try {
      at(x, "stopped");
      cashTo(0);
      watchFees(x.g);
      expect(view().draw!.tonight!.covered).toBe(false);
      cashTo(20_000);
      expect(view().draw!.tonight!.covered).toBe(true);
      const due = view().owed!.dueDay!;
      for (let i = 0; i < 24 && noticeState(x.w, x.c) === "stopped"; i++) x.g.stepHour();
      expect(noticeState(x.w, x.c)).toBe("calm");
      expect(seen.length).toBe(1);
      expect(seen[0]).toMatchObject({ dueDay: due, weeks: 1 });
      watchFees(x.g);
      expect(feed(x.g).ticker.find((l) => l.key === "fees:state")!.text).toBe(FEES.feedPaid);
    } finally {
      x.w.listener = was;
    }
  });
  it("a cash that no longer covers a bill close ahead is said once", () => {
    at(x, "coming");
    cashTo(5_000);
    x.g.stepHour();
    watchFees(x.g);
    cashTo(10);
    x.g.stepHour();
    watchFees(x.g);
    const line = () => feed(x.g).ticker.find((l) => l.key === "fees:state")!.text;
    expect(line()).toContain("no longer covers the next weekly fee");
    cashTo(5_000);
  });
});

describe("a stopped company in debt", () => {
  it("reads that the weekly debt checks run on, on the sheet and in the steps on the page", async () => {
    at(x, "stopped");
    cashTo(0);
    await withMiniDom(async (root) => {
      openFeeSheet("stopped");
      expect(await show(root, FeeSheet)).toContain("The weekly checks on a company in debt keep going as well.");
      closeFeeSheet();
      expect(await page(root)).toContain("the bills and the weekly debt checks keep going");
    });
  });
});

describe("what the token's launch ends", () => {
  it("paying ahead says so before it is paid, on the page and on the band, while the token hasn't launched", async () => {
    at(x, "coming");
    cashTo(5_000);
    const years = x.w.cfg.token.betaYears;
    await withMiniDom(async (root) => {
      expect(await page(root)).toContain(FEES.aheadLaunch(years));
      press(byKey(root, "fees.ahead")[0]!);
      await settle();
      expect(root.textContent).toContain(FEES.aheadEnds);
      x.w.token.launchDay = 0;
      expect(await page(root)).not.toContain(FEES.aheadLaunch(years));
    });
  });
  it("and a filing paid in FD, and credit held, say it too", async () => {
    at(x, "calm", { credit: 10 });
    const r = x.w.fees!.co[x.c.id]!;
    r.auth = true;
    const years = x.w.cfg.token.betaYears;
    try {
      await withMiniDom(async (root) => {
        const t = await page(root);
        expect(t).toContain(FEES.authLaunch(years));
        expect(t).toContain(FEES.creditLaunch(years));
        r.authUsd = true;
        expect(await page(root)).not.toContain(FEES.authLaunch(years));
      });
    } finally {
      r.auth = false;
      delete r.authUsd;
    }
  });
});

describe("What now? while the fees stop the company", () => {
  /** A truck with no driver, the step it would suggest otherwise. */
  const driverless = async (run: () => void | Promise<void>): Promise<void> => {
    const t = x.w.trucksByCompany.get(x.c.id)![0]!;
    const was = t.driverId;
    t.driverId = 0;
    S.whatNow = null;
    try {
      await run();
    } finally {
      t.driverId = was;
      S.whatNow = null;
    }
  };
  it("suggests paying the bill, with how it is paid, and opens the Fees page where the button asks", async () => {
    await driverless(async () => {
      cashTo(5_000);
      at(x, "stopped");
      const p = feeBillPay(x.w, x.c, "fd")!;
      const now = whatNowWords()!;
      expect(now.action).toBe(FEES.nowPay(usdc(p.usd)));
      expect(now.reason).toBe(FEES.nowPayWhy(FEES.payFromFd(fdc(p.fromFd))));
      await withMiniDom(async (root) => {
        askWhatNow();
        expect(await show(root, WhatNowAnswer)).toContain(now.action);
        const n = x.g.log.acts.length;
        press(byKey(root, "now.go")[0]!);
        await settle();
        expect(x.g.log.acts.length, "nothing is paid by it").toBe(n);
        expect(await show(root, FeesPage)).toContain(FEES.billHead);
        expect(faults(root)).toEqual([]);
      });
      at(x, "calm");
      expect(whatNowWords()!.action).not.toContain("weekly fee");
    });
  });
  it("where nothing covers it, bringing money in; in debt, the weekly check with it", async () => {
    await driverless(() => {
      at(x, "stopped");
      const usd = x.c.usd.wallet;
      x.c.usd.wallet = 0;
      try {
        cashTo(12);
        const now = whatNowWords()!;
        expect(now.action).toBe(FEES.nowRaise(usdc(feeBillPay(x.w, x.c, "fd")!.usd)));
        expect(now.reason).toBe(FEES.nowRaiseWhy(FEES.shortBoth(usdc(feeBillPay(x.w, x.c, "fd")!.usd), fdPay(feeBillPay(x.w, x.c, "fd")!.fd), "12", usdc(0))));
        x.c.weeksInDebt = 1;
        expect(whatNowWords()!.reason).toContain("weekly checks in debt");
      } finally {
        x.c.usd.wallet = usd;
        x.c.weeksInDebt = 0;
      }
    });
  });
  it("closed, the way back: its price once it is open, and when it opens before that", async () => {
    await driverless(() => {
      cashTo(5_000);
      at(x, "closed");
      expect(whatNowWords()!.action).toBe(FEES.nowBack(x.c.name));
      expect(whatNowWords()!.reason).toBe(closedLine(view()));
      expect(whatNowWords()!.reason).toContain(usdc(feeComebackPay(x.w, x.c)!.usd));
      at(x, "winding");
      expect(whatNowWords()!.reason).toBe(closedLine(view()));
    });
  });
});

describe("the owner's brokerage while its carrier is stopped", () => {
  it("offers what the engine says it can send, after the moving fee, and says its cash can move over", async () => {
    const { w, c, g } = x;
    if (w.ladder) w.ladder.brokerage = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
    cashTo(120_000);
    const capital = w.cfg.token.staking.roles.broker + w.cfg.permits.brokerLicenseRenewalFd + 5_000;
    expect(g.act({ type: "form_brokerage", name: "Mesa Lantern Logistics", capitalFd: capital }, "carrier")).toEqual({ ok: true });
    const b = g.brokerage!;
    at(x, "stopped");
    cashTo(120.5);
    cashTo(4_000, b);
    expect(brokerageAt(w, c)).toMatchObject({ hold: null, hasCash: true });
    const from = feeMoneyFrom(w, c)!.brokerageFd;
    expect(moneySources(w, c).find((s) => s.key === "brokerage")!.fd).toBe(from);
    await withMiniDom(async (root) => {
      expect(await show(root, MoneyFrom)).toContain(FEES.fromBrokerage(fdc(from)));
      expect(byKey(root, "fees.fromBrokerage").length).toBe(1);
      openFeeSheet("stopped");
      expect(await show(root, FeeSheet)).toContain(FEES.brokerStopped(b.name, null, true));
      expect(faults(root)).toEqual([]);
    });
  });
});

describe("each line says what the engine does", () => {
  const today = () => Math.floor(x.w.t / x.w.cfg.time.gameMinutesPerDay);
  const acct = () => x.w.fees!.co[x.c.id]!;

  it("how far credit goes: the coming bill on the week's most trucks, the later ones on today's", async () => {
    at(x, "coming");
    cashTo(5_000);
    const was = acct().peak;
    const week = x.w.cfg.token.fees.weekDays;
    try {
      acct().peak = x.w.cfg.token.fees.includedTrucks + 2;
      const { peak, today: now } = feeWeekBill(x.w, x.c)!;
      expect(peak.usd).toBeGreaterThan(now.usd);
      const due = view().next!.day;
      // A week at today's bill is less than the coming one: it covers no bill whole, and the ask says so.
      expect(feeCreditCover(x.w, x.c, now.usd)).toMatchObject({ day: due, launchEnds: false });
      // Two weeks pay the coming bill, and leave less than one more.
      expect(coverWords(x.w, view(), 2 * now.usd, "fd")).toBe(FEES.cover(weekdayDate(due + week)));
      for (const cash of [true, false]) {
        switchTo(cash);
        await withMiniDom(async (root) => {
          await page(root);
          press(byKey(root, "fees.ahead")[0]!);
          await settle();
          expect(root.textContent).toContain(FEES.coverPart(peak.trucks, cash));
          expect(root.textContent).not.toMatch(/covers? every bill before/);
        });
      }
      // The same credit, held.
      acct().credit = now.usd;
      await withMiniDom(async (root) => expect(await page(root)).toContain(FEES.creditShort(usdc(now.usd), usdc(peak.usd), false)));
    } finally {
      acct().peak = was;
    }
    at(x, "coming", { credit: 10 });
    switchTo(true);
    const until = feeCreditCover(x.w, x.c)!;
    expect(until).toEqual({ day: view().next!.day + 2 * week, comingLeftUsd: 0, launchEnds: false });
    await withMiniDom(async (root) => {
      expect(await page(root)).toContain(FEES.creditHas(usdc(10), 2, weekdayDate(until.day)));
      expect(await show(root, FeeCard)).toContain(FEES.cardCovered(weekdayDate(until.day)));
    });
  });

  it("credit paid in FD covers nothing past the token's launch, and credit paid in dollars does", async () => {
    const years = x.w.cfg.token.betaYears;
    const t = x.w.cfg.token as { betaYears: number };
    at(x, "coming", { credit: 25 });
    const due = view().next!.day;
    try {
      // The launch a few days past the coming bill: credit paid in FD pays that one and no later one.
      const week = x.w.cfg.token.fees.weekDays;
      t.betaYears = (due + 3) / x.w.cfg.time.daysPerSeason;
      expect(coverWords(x.w, view(), 0, "fd")).toBe(FEES.cover(weekdayDate(due + week)));
      await withMiniDom(async (root) => expect(await page(root)).toContain(FEES.creditHas(usdc(25), 5, weekdayDate(due + week))));
      acct().creditUsd = 25;
      expect(coverWords(x.w, view(), 0, "fd")).toBe(FEES.cover(weekdayDate(due + 5 * week)));
      delete acct().creditUsd;
      // The launch on the bill's own day comes before that midnight's bills.
      t.betaYears = due / x.w.cfg.time.daysPerSeason;
      expect(feeCreditCover(x.w, x.c)).toMatchObject({ day: due, launchEnds: true });
      cashTo(5_000);
      await withMiniDom(async (root) => {
        expect(await page(root)).toContain(FEES.dueCreditEnds);
        press(byKey(root, "fees.ahead")[0]!);
        await settle();
        expect(root.textContent).toContain(FEES.coverNone);
      });
    } finally {
      t.betaYears = years;
      delete acct().creditUsd;
    }
  });

  it("the switch: off, the press takes the company's FD first, and on, only a cash that covers all of it pays", async () => {
    at(x, "stopped");
    cashTo(5_000);
    switchTo(false);
    expect(feeBillPay(x.w, x.c, "fd")!.fromWalletUsd).toBe(0);
    await withMiniDom(async (root) => expect(await page(root)).toContain("if you pay in FD, pressing Pay uses the company's cash first"));
    at(x, "coming");
    await withMiniDom(async (root) => expect(await page(root)).toContain(FEES.cashOffNext));
    expect(FEES.cashOffNext).toContain("whatever your credit doesn't cover of the next bill");
    expect(FEES.cashOffNext).toContain("if the cash covers all of it after that day's costs");
    expect(FEES.cashWhyOff).toContain("uses this same cash first");
    expect(String(HELP["fees.cashOff" as never])).toContain("takes the company's cash first");
  });

  it("a load's pay as the payment terms have it: an own truck's becomes an invoice", async () => {
    at(x, "stopped");
    cashTo(0);
    const p = x.w.cfg.token.payment as { enabled: boolean };
    const was = p.enabled;
    const wallet = x.c.usd.wallet;
    x.c.usd.wallet = 0;
    try {
      for (const on of [true, false]) {
        p.enabled = on;
        const words = FEES.fromNone(on, x.w.cfg.token.payment.cashNow.enabled, true);
        expect(words.includes("become invoices")).toBe(on);
        // Only the free path's lease is paid on delivery; a truck leased from anyone else isn't.
        expect(words.includes("The leased truck a company starts with still pays on delivery")).toBe(on);
        expect(words.includes("Any load your own brokerage booked becomes an invoice too")).toBe(on);
        expect(FEES.fromNone(on, true, false)).not.toContain("brokerage");
        if (moneySources(x.w, x.c).length === 0) await withMiniDom(async (root) => expect(await show(root, MoneyFrom)).toContain(words));
      }
    } finally {
      p.enabled = was;
      x.c.usd.wallet = wallet;
    }
  });

  it("the way back has no last day; what comes in while closed is forfeited, and the auction's FD is kept to its day", async () => {
    at(x, "closed");
    cashTo(0);
    const wallet = x.c.usd.wallet;
    x.c.usd.wallet = 0;
    acct().held = { fd: 640, until: today() + 9 };
    try {
      const words = FEES.backStays({ fd: "640", until: weekdayDate(today() + 9) });
      expect(words).toContain("is forfeited");
      await withMiniDom(async (root) => expect(await page(root)).toContain(words));
    } finally {
      delete acct().held;
      x.c.usd.wallet = wallet;
    }
  });

  it("what a closed company still waits for: trucks to sell, its brokerage's loads, or both", () => {
    expect(FEES.backTrucks(2, true, false)).toMatch(/once its trucks are sold or scrapped\. 2 are/);
    expect(FEES.backTrucks(0, false, true)).toContain("once its brokerage's loads are delivered.");
    expect(FEES.closedWindingTrucks("$5.00", "500", false, true)).not.toContain("used lot");
    expect(FEES.closedWindingTrucks("$5.00", "500", true, true)).toContain("once its trucks are sold or scrapped and its brokerage's loads are delivered");
  });

  it("a closed company's leased truck is named while the wind-up runs: the engine keeps it and charges its week's minimum until the liquidation is over", () => {
    const stays = "Its leased truck goes back when the liquidation ends. Until then, its weekly lease minimum still comes out of the cash.";
    expect(FEES.closedWindingBack("$5.00", "500", "Fri Apr 20", "10 days", false, false, true).startsWith(`It's being liquidated now. ${stays} It can come back`)).toBe(true);
    expect(FEES.closedWindingBack("$5.00", "500", "Fri Apr 20", "10 days", false, false).startsWith("It's being liquidated now, and its trucks are gone. It can come back")).toBe(true);
    expect(FEES.closedWindingTrucks("$5.00", "500", true, false, true)).toContain(`used lot at falling prices. ${stays}`);
    expect(FEES.backWhen("Fri Apr 20", "10 days", false, false, true)).toContain(". Its leased truck goes back when the liquidation ends, and its weekly lease minimum comes out of the cash until then.");
    expect(FEES.backWhen("Fri Apr 20", "10 days", false, false)).toContain(". Its trucks are gone.");
    // Closed through the engine's own rule, so the wind-up that follows is the engine's.
    const x = feesWorld(feesConfig(true));
    expect(feeCloseNow(x.w, x.c)).toBe(null);
    const lease = (x.w.trucksByCompany.get(x.c.id) ?? []).find((t) => t.lease === "npc" && t.status !== "retired")!;
    expect(lease).toBeDefined();
    expect(windingHolds(x.w, x.c)).toMatchObject({ trucks: false, leased: true });
    const line = closedLine(feeView(x.w, x.c)!);
    expect(line).toContain(stays);
    expect(line).not.toMatch(/its trucks are gone/i);
    // The engine's side: through a week of the wind-up the truck stays, and the week's close takes its minimum from the cash.
    const seen: GameEvent[] = [];
    const was = x.w.listener;
    x.w.listener = (e) => {
      seen.push(e);
      was?.(e);
    };
    try {
      for (let h = 0; h < 8 * 24; h++) x.g.stepHour();
    } finally {
      x.w.listener = was;
    }
    expect(x.c.liquidatingSince).not.toBe(null);
    expect(lease.status).not.toBe("retired");
    const taken = seen.filter((e): e is Extract<GameEvent, { kind: "leaseMinimum" }> => e.kind === "leaseMinimum" && e.companyId === x.c.id);
    expect(taken.length).toBeGreaterThan(0);
    expect(taken[0]!.takenFd).toBeGreaterThan(0);
    // Handed back, it is named no more.
    lease.status = "retired";
    expect(windingHolds(x.w, x.c).leased).toBe(false);
  });

  it("the step on coming back names the engine's soonest day: the day after the wind-up's wait, counted from the closing", () => {
    const x = feesWorld(feesConfig(true));
    expect(feeCloseNow(x.w, x.c)).toBe(null);
    const closed = x.c.liquidatingSince!;
    const days = x.w.cfg.insolvency.restartAfterDays + 1;
    const said = feeComebackDay(x.w, x.c)!;
    expect(said.now).toBe(false);
    expect(said.day - closed).toBe(days);
    expect(FEES.stepBack(days, x.w.cfg.token.fees.includedTrucks, null, closeVetDays(x.w))).toContain(`once its liquidation is over, ${days} game days after it closed at the earliest`);
    // The clock agrees: stepped by the hour, the way back opens on that day and on none before it.
    const dayNow = (): number => Math.floor(x.w.t / x.w.cfg.time.gameMinutesPerDay);
    let opened: number | null = null;
    for (let h = 0; h < (days + 3) * 24 && opened === null; h++) {
      x.g.stepHour();
      if (feeComebackDay(x.w, x.c)?.now === true) opened = dayNow();
    }
    expect(opened).toBe(closed + days);
  });

  it("credit held already: the band asks for what is left to pay as more credit", async () => {
    at(x, "coming", { credit: 2 });
    switchTo(false);
    const left = usdc(view().next!.usd);
    await withMiniDom(async (root) => expect(await show(root, FeeNotice)).toContain(`You need at least ${left} more in credit by then to pay it.`));
    at(x, "coming");
    await withMiniDom(async (root) => expect(await show(root, FeeNotice)).toContain(`You need at least ${usdc(view().next!.usd)} in credit by then to pay it.`));
  });

  it("where a fee goes: the wallet's dollars too, before the launch into the pool the token opens with", async () => {
    at(x, "calm");
    const k = x.w.cfg.token.fees;
    const parts = [`${k.burnShare * 100}%`, `${(1 - k.burnShare) * 100}%`] as const;
    expect(k.payIn).toBe("fd");
    await withMiniDom(async (root) => {
      expect(await page(root)).toContain(FEES.whereUsd(...parts, false));
      x.w.token.launchDay = 0;
      expect(await page(root)).toContain(FEES.whereUsd(...parts, true));
    });
  });

  it("nothing light beside a stop or a closure", async () => {
    cashTo(5_000);
    await withMiniDom(async (root) => {
      at(x, "calm");
      const calm = await page(root);
      expect(calm).toContain(FEES.aside);
      expect(calm).toContain(FEES.cashOnAside);
      for (const s of ["stopped", "closed"] as const) {
        at(x, s);
        const t = await page(root);
        for (const joke of [FEES.aside, FEES.cashOnAside]) expect(t).not.toContain(joke);
      }
    });
    expect(String(HELP["fees.card" as never])).not.toContain("surprises");
  });

  it("what is held against what is owed, to the cent", async () => {
    at(x, "stopped");
    const wallet = x.c.usd.wallet;
    x.c.usd.wallet = 0;
    const need = feeBillPay(x.w, x.c, "fd")!.fd;
    try {
      cashTo(need - 0.24);
      const why = billPay(x.w, view(), "fd")!.why!;
      expect(why).toContain(`which is ${fdPay(need)} FD`);
      expect(why).toContain(`The company has ${fdPay(need - 0.24)} FD`);
      expect(fdPay(need - 0.24)).not.toBe(fdPay(need));
      expect(FEES.tonightShort("1", fdPay(view().lacksFd))).toContain("0.24 FD short");
    } finally {
      x.c.usd.wallet = wallet;
    }
  });

  it("the brokerage while its carrier is stopped: what holds its cash, or that it has none", async () => {
    const b = x.g.brokerage!;
    at(x, "stopped");
    cashTo(0, b);
    expect(brokerageAt(x.w, x.c)).toMatchObject({ hold: null, hasCash: false });
    const sheetText = async () => {
      openFeeSheet("stopped");
      let t = "";
      await withMiniDom(async (root) => void (t = await show(root, FeeSheet)));
      return t;
    };
    expect(await sheetText()).toContain("It has no cash to move over.");
    cashTo(4_000, b);
    b.weeksInDebt = 1;
    expect(brokerageAt(x.w, x.c)!.hold).toBe("debt");
    expect(await sheetText()).toContain("it was too far in debt at its last weekly check");
    b.weeksInDebt = 0;
    b.tierGraceDay = today() + 5;
    expect(brokerageAt(x.w, x.c)!.hold).toBe("stake");
    b.tierGraceDay = null;
  });

  it("the brokerage of a closed carrier: a bar of its own keeps it closed past the way back", () => {
    const b = x.g.brokerage!;
    at(x, "closed");
    const r = acct() as { bro?: number; broBar?: number | null };
    r.bro = b.id;
    const line = () => sheetWords(view(), x.c.name, true).folds.flatMap((d) => d.lines).find((l) => l.startsWith(b.name))!;
    try {
      expect(line()).toContain("It comes back with the carrier");
      r.broBar = today() + 60;
      expect(line()).toContain(`can't come back with the carrier before ${weekdayDate(today() + 60)}`);
      r.broBar = today();
      expect(line()).toContain("It comes back with the carrier");
      r.broBar = PERMANENT_BAR;
      expect(line()).toContain("barred for good");
      expect(line()).not.toContain("It comes back with the carrier");
    } finally {
      delete r.bro;
      delete r.broBar;
    }
  });

  it("what a close takes and leaves, and what comes back: lending-pool deposits stay, and invoices are named as such", () => {
    for (const s of [FEES.closeForfeit("50%", "50%", true), FEES.closeForfeit("50%", "50%", false), FEES.backWith(true, 365)]) expect(s).toMatch(/[Dd]eposits in the lending pools and the dollars in your wallet/);
    expect(FEES.backWith(true, 365)).toContain("no cash except what was set aside");
    for (const s of [FEES.closeForfeit("50%", "50%", true), FEES.closeForfeit("50%", "50%", false), FEES.closeKept("7"), FEES.closedForfeited("50%", "50%"), FEES.backPaper("7"), FEES.backAskPaper("7")]) {
      expect(s).toContain("invoices");
      expect(s).not.toContain("paper");
    }
    for (const s of [FEES.feedBack, FEES.backNow]) {
      expect(s(3, true)).toContain("Until you file its authority again, it can run up to 3 trucks and can't sell FD.");
      expect(s(3, false)).toContain("Until you file its authority again, it can run up to 3 trucks.");
    }
    expect(FEES.dueCredit("Fri", "2 days")).toContain("Right now");
  });
});

describe("the records a comeback keeps", () => {
  it("with reputation in three parts, failures stay and the old safety record counts for its days; without it, both start again", async () => {
    const three = x.w.cfg.reputation.threeParts as { enabled: boolean; refileLookbackDays: number };
    const was = three.enabled;
    at(x, "closed");
    try {
      for (const on of [true, false]) {
        three.enabled = on;
        expect(oldSafetyDays(x.w)).toBe(on ? three.refileLookbackDays : null);
        await withMiniDom(async (root) => {
          const t = await page(root);
          expect(t.includes("records start fresh")).toBe(!on);
          expect(t.includes(`failures on its record still count, and for ${three.refileLookbackDays} game days its old safety record counts too`)).toBe(on);
          expect(t).toContain(FEES.stepBack(x.w.cfg.insolvency.restartAfterDays + 1, x.w.cfg.token.fees.includedTrucks, oldSafetyDays(x.w), closeVetDays(x.w)));
        });
      }
    } finally {
      three.enabled = was;
    }
  });
});

describe("a bill the token's launch comes before", () => {
  const acct = () => x.w.fees!.co[x.c.id]!;
  const token = () => x.w.cfg.token as { betaYears: number };
  const buys = /in credit by then|nothing stops|pay a week ahead now|covers? every bill before/;

  for (const before of [0, 5])
    it(`${before === 0 ? "on the launch's own day" : "in the days after it"}: credit paid in FD is said to end first, on the band, the card and the page, and no week ahead is offered`, async () => {
      const years = token().betaYears;
      try {
        for (const cash of [true, false])
          for (const credit of [25, 0]) {
            at(x, "coming", { credit });
            switchTo(cash);
            cashTo(20);
            const due = view().next!.day;
            token().betaYears = (due - before) / x.w.cfg.time.daysPerSeason;
            const ends = FEES.dueCreditEnds;
            const v = view();
            expect(v.state).toBe("coming");
            expect(v.launch).toBe(true);
            // The bill without the credit is the engine's own, on the week's most trucks.
            const bill = feeWeekBill(x.w, x.c)!.peak.usd;
            expect(v.next!.usd).toBe(bill);
            await withMiniDom(async (root) => {
              const band = await show(root, FeeNotice);
              if (credit > 0 || !cash) expect(band).toContain(ends);
              expect(band).toContain(usdc(bill));
              expect(band).not.toMatch(buys);
              expect(byKey(root, "fees.payWeek").length).toBe(0);
              const card = await show(root, FeeCard);
              if (credit > 0 || !cash) expect(card).toContain(ends);
              expect(card).not.toMatch(buys);
              const t = await page(root);
              if (credit > 0 || !cash) expect(t).toContain(ends);
              expect(t).not.toContain("Right now, your credit covers all of it");
              expect(t).not.toMatch(/in credit by then|covers? every bill before/);
            });
          }
      } finally {
        token().betaYears = years;
      }
    });

  it("the feed says it too, in place of paying ahead", () => {
    const years = token().betaYears;
    try {
      at(x, "calm");
      watchFees(x.g);
      at(x, "dueSoon");
      switchTo(false);
      token().betaYears = view().next!.day / x.w.cfg.time.daysPerSeason;
      x.w.t += 1;
      watchFees(x.g);
      const line = JSON.stringify(feed(x.g));
      expect(line).toContain("The token launches before this bill is paid");
      expect(line).not.toContain("Pay enough ahead on the banner");
    } finally {
      x.w.t -= 1;
      token().betaYears = years;
    }
  });

  it("with the launch past the bill, credit reads as before", () => {
    at(x, "coming", { credit: 25 });
    expect(view()).toMatchObject({ state: "calm", launch: false });
    expect(acct().credit).toBe(25);
  });
});

describe("a company being wound up, not for unpaid fees", () => {
  const today = () => Math.floor(x.w.t / x.w.cfg.time.gameMinutesPerDay);
  const bro = () => x.g.brokerage!;
  const acct = () => x.w.fees!.co[x.c.id]!;
  /** The company wound up now, with a bill due or none: `why`, for its debts, under a bar with an end, or barred for good. */
  function wind(due: boolean, why: "debts" | "bar" | "good" = "debts", o: { fd?: number; wallet?: number; credit?: number; held?: number } = {}): void {
    at(x, due ? "stopped" : "calm", { credit: o.credit });
    acct().liq = true;
    x.c.liquidatingSince = today();
    if (why !== "debts") {
      x.c.authority.status = "revoked";
      x.c.authority.barredUntil = why === "good" ? PERMANENT_BAR : today() + 90;
    }
    cashTo(o.held ?? 500);
    cashTo(o.fd ?? 20_000, bro());
    x.c.usd.wallet = o.wallet ?? 50;
  }
  let wallet = 0;
  beforeAll(() => void (wallet = x.c.usd.wallet));
  afterEach(() => {
    x.c.usd.wallet = wallet;
    bro().weeksInDebt = 0;
    x.c.authority.barredUntil = null;
    cashTo(5_000);
    delete acct().creditUsd;
  });

  it("the bill can be paid now: the button, and an ask that names the brokerage's FD and the wallet's dollars, and nothing of the company's", async () => {
    for (const why of ["debts", "bar", "good"] as const)
      for (const [fd, inWallet] of [[20_000, 50], [120, 50], [0, 50]] as const) {
        wind(true, why, { fd, wallet: inWallet });
        const p = feeBillPay(x.w, x.c)!;
        expect(p).toMatchObject({ now: true, fromFd: 0 });
        expect(view()).toMatchObject({ windUp: true, barred: why === "good", closeDay: null, draw: null });
        const how =
          p.fromWalletUsd === 0 ? FEES.windFromBro(fdPay(p.fromBrokerageFd), bro().name) : p.fromBrokerageFd === 0 ? FEES.windFromWallet(usdc(p.fromWalletUsd)) : FEES.windFromBoth(fdPay(p.fromBrokerageFd), bro().name, usdc(p.fromWalletUsd), perFd(view().priceUsd));
        await withMiniDom(async (root) => {
          for (const part of [FeeNotice, FeesPage]) {
            S.tab = "money";
            openFees();
            const t = await show(root, part);
            expect(t).not.toMatch(/waits for your restart|paid after its restart|can't be paid now|no fee left to pay|the company closes at/);
            if (why === "good") expect(t).not.toMatch(/after the restart/);
            const go = byKey(root, "fees.payWind")[0]!;
            expect(refusedFor(go)).toBeNull();
            press(go);
            await settle();
            expect(root.textContent).toContain(FEES.windPayAsk(usdc(p.usd), how, bro().name));
            expect(faults(root)).toEqual([]);
          }
          openFeeSheet("stopped");
          const s = await show(root, FeeSheet);
          expect(s).toContain(how);
          expect(s).toContain(why === "good" ? FEES.windUpBarred : FEES.windUpLeft);
          expect(await show(root, FeeCard)).toContain(FEES.windUpDue(usdc(p.usd), feeWindUpFunds(x.w, x.c)!.fd > 0 ? bro().name : null));
        });
        expect(feeWordsGone(x.w, x.c, FEES.refusedWindUp)).toBe(false);
      }
  });

  it("the brokerage's screens wait only for the bill, the company's own for the restart, or for good", () => {
    wind(true);
    expect(waitWords(x.w, x.c)).toEqual({ own: FEES.refusedWindUp, broker: FEES.refusedBrokerWind });
    wind(true, "good");
    expect(waitWords(x.w, x.c)).toEqual({ own: FEES.windUpBarred, broker: FEES.refusedBrokerWind });
    expect(FEES.refusedBrokerWind).toBe("Your carrier owes a fee, so that has to wait. Once you pay on the banner, it no longer stops your brokerage.");
    expect(FEES.windUpBarred).not.toContain("pay");
  });

  it("a filing still waits for the restart, whatever is held", async () => {
    wind(true);
    await withMiniDom(async (root) => {
      await page(root);
      expect(refusedFor(byKey(root, "sale.file")[0]!)).toBe(FEES.windUpFile);
    });
    expect(feeRefusal("the company is being liquidated: filing its authority or buying Pro has to wait for its restart")).toBe(FEES.windUpFile);
  });

  it("each refusal, as the engine gives it, says what is missing and what opens it", async () => {
    // Too little in both.
    wind(true, "debts", { fd: 120, wallet: 3 });
    const reason = () => feeBillPay(x.w, x.c)!.refusal!;
    const need = { usd: usdc(5), fd: fdPay(feeBillPay(x.w, x.c)!.fd) };
    const why = () => billPay(x.w, view(), "fd")!.why;
    expect(reason()).toBe("not enough FD in its brokerage or dollars");
    expect(why()).toBe(FEES.windShortBoth(need, bro().name, "120", null, usdc(3)));
    expect(feeRefusal(reason())).toBe(FEES.windShortBoth(null, bro().name, "120", null, usdc(3)));
    await withMiniDom(async (root) => {
      const t = await show(root, FeeNotice);
      expect(refusedFor(byKey(root, "fees.payWind")[0]!)).toBe(why());
      openFeeSheet("stopped");
      expect(await show(root, FeeSheet)).toContain(why()!);
      expect(t).not.toContain(FEES.payShort);
    });
    // The brokerage may not send money.
    bro().weeksInDebt = 1;
    expect(reason()).toBe("not enough dollars, and its brokerage can't pay now: it was past the debt limit at its last weekly check");
    expect(why()).toBe(FEES.windShortHeld(bro().name, "debt", usdc(5), usdc(3)));
    expect(why()).toContain("It can pay again once a weekly check finds it back within the debt limit, if it holds enough.");
    expect(feeRefusal("its brokerage can't pay now: it was past the debt limit at its last weekly check")).toBe(FEES.windAheadHeld(bro().name, "debt"));
    bro().weeksInDebt = 0;
    expect(feeRefusal("not enough FD in its brokerage")).toBe(FEES.windAheadShort(null, bro().name, "120", null));
    // No brokerage.
    const partner = x.c.partnerId;
    x.c.partnerId = undefined;
    try {
      expect(reason()).toBe("not enough dollars");
      expect(why()).toBe(FEES.windShortWallet(usdc(5), usdc(3), false));
      expect(why()).toContain("you don't have a brokerage to pay from");
      expect(feeRefusal("during its liquidation, a company's weeks ahead are paid in FD by its brokerage, and it has none")).toBe(FEES.windAheadNone(false));
    } finally {
      x.c.partnerId = partner;
    }
  });

  it("where the money can come from reads the engine's funds: what may pay, what is kept back, and why it can't", async () => {
    at(x, "calm");
    cashTo(30_000);
    cashTo(20_000, bro());
    expect(x.g.act({ type: "transfer_capital", fd: 3_000 }, "carrier")).toEqual({ ok: true });
    wind(true, "debts", { held: -500 });
    const u = feeWindUpFunds(x.w, x.c)!;
    expect(u.callBackFd).toBeGreaterThan(0);
    await withMiniDom(async (root) => {
      const t = await page(root);
      expect(t).toContain(FEES.fromHead);
      expect(t).toContain(FEES.windFromBroCash(fdPay(u.fd)));
      expect(t).toContain(FEES.windFromKept(fdc(u.callBackFd)));
      expect(t).toContain(usdc(50));
      expect(t).not.toContain(FEES.fromLead);
      // Barred for good nothing is called back.
      wind(true, "good", { held: -500 });
      expect(await page(root)).not.toContain("is held back");
      // Short of the bill over what is kept: the reason names it.
      wind(true, "debts", { held: -500, fd: 600, wallet: 1 });
      const short = feeWindUpFunds(x.w, x.c)!;
      expect(feeBillPay(x.w, x.c)!.refusal).toBe("not enough FD in its brokerage over the capital to be called back or dollars");
      expect(billPay(x.w, view(), "fd")!.why).toBe(FEES.windShortBoth({ usd: usdc(5), fd: "500" }, bro().name, fdPay(short.fd), fdc(short.callBackFd), usdc(1)));
      wind(true);
      bro().weeksInDebt = 1;
      expect(await page(root)).toContain(FEES.windFromHeld("debt"));
      expect(faults(root)).toEqual([]);
    });
  });

  it("the feed tells a payment: the bills due or the weeks ahead, and what paid it", () => {
    wind(true, "debts", { fd: 120 });
    const seen: GameEvent[] = [];
    const was = x.w.listener;
    x.w.listener = (e) => void seen.push(e);
    try {
      expect(x.g.act({ type: "pay_fee", in: "fd" }, "carrier")).toEqual({ ok: true });
      cashTo(20_000, bro());
      expect(x.g.act({ type: "pay_fee", in: "fd", prepayWeeks: 2 }, "carrier")).toEqual({ ok: true });
    } finally {
      x.w.listener = was;
    }
    const [bill, ahead] = seen.filter((e): e is Extract<GameEvent, { kind: "feePaidInWindUp" }> => e.kind === "feePaidInWindUp");
    expect(feeInWindUpLine(x.w, bill!)).toBe(`The weekly fee is paid while the company is being liquidated: $5.00, 120 FD from ${bro().name}'s cash and ${usdc(bill!.fromWalletUsd)} from your wallet.`);
    expect(feeInWindUpLine(x.w, ahead!)).toBe(`2 weeks are paid ahead while the company is being liquidated: ${usdc(ahead!.usd)}, ${fdPay(ahead!.fromBrokerageFd)} FD from ${bro().name}'s cash.`);
  });

  it("nothing due: no word that it runs again, and weeks ahead whole from the brokerage's cash, for the bills after the restart", async () => {
    wind(true);
    watchFees(x.g);
    wind(false, "debts", { credit: 5 });
    x.w.t += 1;
    const lines = JSON.stringify(feed(x.g));
    watchFees(x.g);
    x.w.t -= 1;
    expect(JSON.stringify(feed(x.g))).toBe(lines);
    expect(view()).toMatchObject({ state: "calm", windUp: true, next: null });
    const cover = feeCreditCover(x.w, x.c, x.w.cfg.token.fees.weekUsd)!;
    await withMiniDom(async (root) => {
      expect(await show(root, FeeCard)).toContain(FEES.windUpClear);
      const t = await page(root);
      expect(t).toContain(FEES.windUpNext(false));
      expect(t).toContain(FEES.coverWind(weekdayDate(feeCreditCover(x.w, x.c)!.day)));
      const go = byKey(root, "fees.ahead")[0]!;
      expect(go.textContent).toContain(usdc(x.w.cfg.token.fees.weekUsd));
      press(go);
      await settle();
      expect(root.textContent).toContain(`${FEES.aheadFromBro(bro().name)} ${FEES.coverWind(weekdayDate(cover.day))}`);
      expect(faults(root)).toEqual([]);
      cashTo(120, bro());
      await page(root);
      expect(refusedFor(byKey(root, "fees.ahead")[0]!)).toBe(FEES.windAheadShort(fdPay(500), bro().name, "120", null));
    });
  });

  it("barred for good: no weeks ahead sold, no next bill day and no restart", async () => {
    expect(feeRefusal("no bill falls due for a company barred for good: there are no weeks to pay ahead")).toBe(FEES.aheadBarred);
    expect(feeRefusal("the company is barred for good: it can't file its authority or buy Pro")).toBe(FEES.windUpFileBarred);
    for (const due of [true, false]) {
      wind(due, "good", { credit: due ? 0 : 5 });
      expect(feeCreditCover(x.w, x.c)).toBeNull();
      await withMiniDom(async (root) => {
        const t = await page(root);
        expect(t).not.toContain(FEES.aheadHead);
        expect(byKey(root, "fees.ahead").length).toBe(0);
        expect(t).toContain(FEES.windUpBarred);
        expect(t).toContain(FEES.windUpNextBarred(false));
        for (const tonight of [true, false]) expect(FEES.windUpNextBarred(tonight)).toContain("There are no weeks to pay ahead.");
        expect(t).not.toMatch(/no (weekly fee|bill)[^.]*(any more|comes)|it's the last/i);
        expect(refusedFor(byKey(root, "sale.file")[0]!)).toBe(FEES.windUpFileBarred);
        if (!due) expect(t).toContain(FEES.creditBarred(usdc(5)));
        expect(t).not.toContain(FEES.creditNone);
        expect(t).not.toMatch(/after the restart|waits for the restart|until the restart|For you right now: your next bill|covers? every bill before/);
      });
    }
  });

  it("nothing light and no steps while it is wound up, with nothing due and every button open, or barred for good", async () => {
    for (const why of ["debts", "good"] as const) {
      wind(false, why);
      acct().auth = true;
      try {
        await withMiniDom(async (root) => {
          const t = await page(root);
          expect(byKey(root, "sale.file").length).toBe(0);
          for (const joke of [FEES.aside, FEES.cashOnAside, FEES.aheadFullAside]) expect(t).not.toContain(joke);
          expect(t).not.toContain(FEES.stepsHead);
          at(x, "calm");
          cashTo(5_000);
          expect(await page(root)).toContain(FEES.stepsHead);
        });
      } finally {
        acct().auth = false;
      }
    }
  });

  it("paying a bill ends the fee's stop on the brokerage: no line says it runs again", async () => {
    wind(true);
    await withMiniDom(async (root) => {
      const t = await show(root, FeeNotice);
      expect(t).toContain(FEES.windUpStarts(bro().name));
      expect(byKey(root, "fees.moreWind").length).toBe(1);
      expect(byKey(root, "fees.more").length).toBe(0);
    });
    for (const s of [FEES.windUpStarts("B"), FEES.windPayAsk("$5.00", "", "B"), FEES.windPaid("B"), FEES.refusedBrokerWind]) {
      expect(s).toContain("no longer stops ");
      expect(s).not.toMatch(/start|running again/);
    }
    expect(FEES.windPaid(null)).toBe("Fee paid. Nothing is due now.");
  });

  it("a brokerage with no FD to pay isn't named as paying, and what is kept back is no more than it holds", async () => {
    at(x, "calm");
    cashTo(30_000);
    cashTo(20_000, bro());
    expect(x.g.act({ type: "transfer_capital", fd: 3_000 }, "carrier")).toEqual({ ok: true });
    wind(true, "debts", { held: -500, fd: 40 });
    const u = feeWindUpFunds(x.w, x.c)!;
    expect(u.fd).toBe(0);
    expect(u.callBackFd).toBeGreaterThan(40);
    expect(view().funds!.keptFd).toBe(40);
    await withMiniDom(async (root) => {
      expect(await show(root, FeeNotice)).toContain(FEES.windUpDue(usdc(5), null));
      expect(await page(root)).toContain(FEES.windFromKept("40"));
      wind(true, "debts", { held: -500, fd: 0 });
      expect(view().funds!.keptFd).toBe(0);
      expect(await page(root)).not.toContain("is held back");
    });
  });

  it("the first night: the credit pays the week that ends then, and waits after", async () => {
    wind(false, "debts", { credit: 10 });
    acct().liq = false;
    acct().next = today() + 1;
    expect(view().windTonight).toBe(true);
    const cover = feeCreditCover(x.w, x.c)!;
    expect(cover.comingLeftUsd).toBe(0);
    expect(coverWords(x.w, view(), 0, "fd")).toBe(FEES.coverWindTonight(weekdayDate(cover.day)));
    // Tonight's week and no more, or a part of the next: the day the engine names is then the first bill after the restart.
    for (const why of ["debts", "bar"] as const)
      for (const more of [0, 1]) {
        wind(false, why, { credit: 20 });
        acct().liq = false;
        acct().next = today() + 1;
        acct().credit = 0;
        const tonight = feeCreditCover(x.w, x.c)!.comingLeftUsd;
        acct().credit = tonight + more;
        const only = feeCreditCover(x.w, x.c)!;
        expect(only.comingLeftUsd).toBe(0);
        expect(coverWords(x.w, view(), 0, "fd")).toBe(FEES.coverWindTonightOnly);
        acct().credit = tonight + x.w.cfg.token.fees.weekUsd;
        const next = feeCreditCover(x.w, x.c)!;
        expect(next.day).toBe(only.day + x.w.cfg.token.fees.weekDays);
        expect(coverWords(x.w, view(), 0, "fd")).toBe(FEES.coverWindTonight(weekdayDate(next.day)));
      }
    wind(false, "debts", { credit: 10 });
    acct().liq = false;
    acct().next = today() + 1;
    acct().credit = 2;
    expect(feeCreditCover(x.w, x.c)!.comingLeftUsd).toBeGreaterThan(0);
    expect(coverWords(x.w, view(), 0, "fd")).toBe(FEES.coverWindPart(true));
    acct().next = today() + 9;
    expect(feeCreditCover(x.w, x.c)!.comingLeftUsd).toBeGreaterThan(0);
    expect(coverWords(x.w, view(), 0, "fd")).toBe(FEES.coverWindPart(false));
  });

  it("selling, once the token trades: a filed company's fee holds it, and nothing else; an unfiled one's filing waits for the restart", async () => {
    try {
      for (const why of ["debts", "good"] as const)
        for (const filed of [true, false]) {
          wind(true, why);
          acct().auth = filed;
          x.w.token.launchDay = today();
          await withMiniDom(async (root) => {
            draw(root, h("div", null, h(FdSale as never, { c: x.c })));
            await settle();
            const said = byKey(root, filed ? "money.sellFd" : "sale.sellUnfiled")[0]!.getAttribute("data-help-shut");
            expect(said).toBe(filed ? SALE.shutWindUpFiled : why === "good" ? FEES.windUpBarred : SALE.shutWindUp);
            expect(root.textContent).not.toContain(SALE.howFullAside);
          });
          // The engine: the bill paid, only the authority may hold a sale.
          const sell = () => x.g.act({ type: "sell_fd", fd: 1e12 }, "carrier");
          expect(sell()).toMatchObject({ reason: "a fee is due: pay it first" });
          expect(x.g.act({ type: "pay_fee", in: "fd" }, "carrier")).toEqual({ ok: true });
          expect(sell()).toMatchObject({ reason: "only unlocked FD can be sold" });
          expect(saleShut(x.w, x.c)).toBeNull();
        }
    } finally {
      acct().auth = false;
    }
  });

  it("no aside in the allowance while it is wound up, its odometer full", async () => {
    try {
      acct().auth = true;
      const odo = x.w.cfg.token.exchange.allowance.rampMiles;
      const was = { ...acct() };
      for (const [winding, joke] of [[false, true], [true, false]] as const) {
        if (winding) wind(false);
        else at(x, "calm");
        cashTo(5_000);
        x.w.token.launchDay = today();
        x.w.allowance!.odo[x.c.id] = odo * 50;
        await withMiniDom(async (root) => {
          draw(root, h("div", null, h(FdSale as never, { c: x.c })));
          await settle();
          expect(saleShut(x.w, x.c)).toBeNull();
          expect(root.textContent.includes(SALE.howFullAside)).toBe(joke);
        });
      }
      Object.assign(acct(), was);
    } finally {
      acct().auth = false;
    }
  });

  it("the presses that wait for the restart stay shut through it, a fee due or not, each with the reason; the brokerage's don't", async () => {
    const orders: [Action["type"], boolean][] = [["reposition_truck", true], ["book_load", true], ["buy_asset", true], ["offer_staff", true], ["sell_fd", false], ["park_truck", false], ["pay_fee", false], ["reserve_withdraw", false]];
    for (const why of ["debts", "bar", "good"] as const) {
      wind(false, why);
      const words = why === "good" ? FEES.windUpBarred : FEES.waitWindUp;
      for (const [type, shut] of orders) {
        if (type === "park_truck" && why !== "debts") continue;
        expect([why, type, feeShutFor(type)]).toEqual([why, type, shut ? words : null]);
        expect(feeShutFor(type, "brokerage")).toBeNull();
      }
      await withMiniDom(async (root) => {
        const t = await show(root, FeeShutLine);
        expect(t).toContain(why === "good" ? FEES.windUpBarred : FEES.shutWindUpPaid);
        expect(t).not.toContain("can be paid now");
        draw(root, h("div", null, h(Btn as never, { act: "reposition_truck", help: "fees.see" }, "Run empty")));
        await settle();
        expect(refusedFor(byKey(root, "fees.see")[0]!)).toBe(words);
        expect(saysWhy(byKey(root, "fees.see")[0]! as never)).toBe(true);
        wind(true, why);
        expect(feeShutFor("reposition_truck")).toBe(why === "good" ? FEES.windUpBarred : FEES.refusedWindUp);
        // Only the fee holds these: the wind-up doesn't refuse them.
        for (const type of why === "debts" ? (["set_staff_pay", "park_truck", "send_home", "transfer_capital"] as const) : (["transfer_capital"] as const)) {
          expect([why, type, feeShutFor(type)]).toEqual([why, type, FEES.refusedWindFee]);
          expect(feeRefusal("a fee is due: pay it first", type)).toBe(FEES.refusedWindFee);
        }
        expect(feeWordsGone(x.w, x.c, FEES.refusedWindFee)).toBe(false);
        expect(feeRefusal("a fee is due: pay it first", "book_load")).toBe(why === "good" ? FEES.windUpBarred : FEES.refusedWindUp);
        expect(await show(root, FeeShutLine)).toContain(why === "good" ? FEES.windUpBarred : FEES.shutWindUp);
      });
    }
    // The engine refuses them with nothing due.
    wind(false);
    const truck = x.w.trucksByCompany.get(x.c.id)![0]!;
    expect(x.g.act({ type: "reposition_truck", truckId: truck.id, hubId: "LAX" } as never, "carrier")).toEqual({ ok: false, reason: "the company is being liquidated" });
    at(x, "calm");
    expect(feeShutFor("reposition_truck")).toBeNull();
    await withMiniDom(async (root) => expect(await show(root, FeeShutLine)).toBe(""));
    for (const s of [FEES.shutWindUp, FEES.shutWindUpPaid]) expect(s).toContain("the buttons here that start work or buy anything have to wait for its restart.");
  });

  /** insolvency.blocksStandingOrders on or off in this world while `run` runs. */
  const withBlock = async (on: boolean, run: () => void | Promise<void>): Promise<void> => {
    const cfg = x.w.cfg;
    const first = x.c.firstHandBidDay;
    x.c.firstHandBidDay = 0; // its first load by hand done: the dispatcher's desk is open
    x.w.cfg = { ...cfg, insolvency: { ...cfg.insolvency, blocksStandingOrders: on } } as EconomyConfig;
    try {
      await run();
    } finally {
      x.w.cfg = cfg;
      x.c.firstHandBidDay = first;
    }
  };

  it("the dispatcher's presses wait for the restart where the world's setting says so, with an invoice cashed and a Reserve deposit", async () => {
    const orders = () => x.g.act({ type: "set_standing_orders", orders: [] }, "carrier");
    for (const due of [true, false])
      for (const on of [true, false])
        await withBlock(on, async () => {
          wind(due);
          const words = due ? FEES.refusedWindUp : FEES.waitWindUp;
          expect(feeShutFor("set_standing_orders")).toBe(on ? words : null);
          expect(orders()).toEqual(on ? { ok: false, reason: "the company is being liquidated" } : { ok: true });
          for (const type of ["reserve_deposit", "cash_invoice"] as const) expect(feeShutFor(type)).toBe(words);
          expect(depositReserve(x.w, x.c, 10)).toBe("the company is being liquidated");
          await withMiniDom(async (root) => {
            S.tab = "fleet";
            draw(root, h("div", null, h(DispatcherCard as never, null)));
            await settle();
            for (const key of ["desk.bidForMe", "desk.save", "desk.defaults", "desk.homeLess", "desk.homeMore"]) expect([key, refusedFor(byKey(root, key)[0]!)]).toEqual([key, on ? words : null]);
            expect(saysWhy(byKey(root, "desk.bidForMe")[0]! as never)).toBe(on);
            const styles = all(root).filter((e) => /^desk\.style/.test(e.getAttribute("data-help") ?? ""));
            expect(styles.length).toBe(3);
            for (const e of styles) expect(refusedFor(e)).toBe(on ? words : null);
          });
        });
    // The brokerage's own orders stay its own, and nothing waits while it runs.
    await withBlock(true, () => {
      wind(false);
      expect(feeShutFor("set_standing_orders", "brokerage")).toBeNull();
      at(x, "calm");
      expect(feeShutFor("set_standing_orders")).toBeNull();
      expect(orders()).toEqual({ ok: true });
    });
  });

  it("Needs you offers no press the engine refuses in a wind-up, and the rest stay", async () => {
    const keys = () => needs().map((n) => n.key.split(":").slice(-2)[0]);
    const kept = x.c.orders;
    x.c.orders = [];
    try {
      await withBlock(true, () => {
        at(x, "calm");
        expect(needs().some((n) => n.button === DISPATCHER.letBid)).toBe(true);
        for (const due of [false, true]) {
          wind(due);
          for (const n of needs()) if (n.order && n.company !== "brokerage") expect([n.key, feeShutFor(n.order, "carrier")]).toEqual([n.key, null]);
          expect(needs().some((n) => n.button === DISPATCHER.letBid)).toBe(false);
          expect(keys().filter((k) => ["idle", "wall", "driver", "dispatch"].includes(k!))).toEqual([]);
          for (const a of attentionItems()) expect(["driver", "dispatch", "cure"].some((k) => a.key.startsWith(k))).toBe(false);
        }
      });
      const w = x.w;
      expect(windUpRefuses(w, x.c, "send_home")).toBe(true); // the fee
      wind(false);
      expect(windUpRefuses(w, x.c, "send_home")).toBe(false);
      at(x, "stopped");
      expect(windUpRefuses(w, x.c, "book_load")).toBe(false); // a stop's own words stand there
    } finally {
      x.c.orders = kept;
    }
  });

  it("the two lists of orders are the engine's own", () => {
    const src = readFileSync(new URL("../../../packages/engine/src/actions.ts", import.meta.url), "utf8");
    const list = (name: string) => [...src.match(new RegExp(`const ${name} = new Set<[^(]*\\(\\[([^\\]]*)\\]`))![1]!.matchAll(/"(\w+)"/g)].map((q) => q[1]);
    expect([...WIND_UP_SHUT]).toEqual(list("LIQUIDATING_BLOCKED"));
    expect([...REVOKED_OPEN]).toEqual(list("ALLOWED_REVOKED"));
  });

  it("a week that ends at the first midnight is said to fall due then", () => {
    wind(false);
    acct().liq = false;
    acct().next = today() + 1;
    expect(view().windTonight).toBe(true);
    expect(windUpLine(view())).toContain(FEES.windUpNext(true));
    x.c.authority.status = "revoked";
    x.c.authority.barredUntil = PERMANENT_BAR;
    expect(view()).toMatchObject({ barred: true, windTonight: true });
    expect(windUpLine(view())).toContain("The week that ends tonight is still due at midnight. There are no weeks to pay ahead.");
    acct().next = today() + 9;
    expect(view().windTonight).toBe(false);
  });
});

describe("a company in debt, once it is being wound up", () => {
  it("reads no warning that it will be: not in Needs you, its notices, or on Money", async () => {
    at(x, "calm");
    cashTo(-6_000);
    x.c.weeksInDebt = 4;
    S.tab = "money";
    try {
      x.w.ledger.post(x.w.t, "faucet:test", reserveAccount(x.c.id), 300, "test:reserve");
      expect(reserveNeed(x.w, x.c)?.key).toBe("reserve:count");
      expect(needs().some((n) => /weeks-in-debt count is running/.test(n.text))).toBe(true);
      const said = () => [...attentionItems(), ...needs()].filter((n) => n.key.includes("debt:"));
      expect(said().length).toBeGreaterThanOrEqual(2);
      await withMiniDom(async (root) => {
        expect(await show(root, Money)).toContain(GUIDE_LABEL.debt);
        x.c.liquidatingSince = Math.floor(x.w.t / x.w.cfg.time.gameMinutesPerDay);
        expect(said()).toEqual([]);
        expect(attentionItems().some((n) => n.key === "cash")).toBe(false);
        // Nor of a count running, with cash under zero and FD in the Reserve.
        expect(needs().filter((n) => /weeks-in-debt|weekly check|Reserve covers/.test(n.text))).toEqual([]);
        expect(reserveDebtLine(x.w, x.c)).toBeNull();
        expect(reserveNeed(x.w, x.c)).toBeNull();
        const t = await show(root, Money);
        expect(t).not.toContain(GUIDE_LABEL.debt);
        expect(t).not.toMatch(/weekly checks/);
      });
      expect(dueMilestone(x.w, x.c, () => false)?.m.key).not.toBe("debt");
    } finally {
      x.w.ledger.post(x.w.t, reserveAccount(x.c.id), "sink:test", x.w.ledger.balance(reserveAccount(x.c.id)), "test:reserve");
      x.c.liquidatingSince = null;
      x.c.weeksInDebt = 0;
      cashTo(5_000);
    }
  });
});

describe("What now? while a company is wound up", () => {
  it("names no day for one barred for good, and the bar's own end for one barred for a time", () => {
    at(x, "calm");
    const a = x.c.authority as { status: string; barredUntil: number | null };
    const was = { ...a };
    const today = Math.floor(x.w.t / x.w.cfg.time.gameMinutesPerDay);
    x.c.liquidatingSince = today;
    a.status = "revoked";
    try {
      a.barredUntil = PERMANENT_BAR;
      let step = nextAction(x.w.cfg, x.w, x.c);
      expect(step).toEqual({ rule: 0, kind: "liquidating", restartDay: null });
      expect(whatNowWords()!.reason).toBe(NOW.liquidatingBarred);
      expect(NOW.liquidatingBarred).not.toMatch(/You('ll)? start again|being sold/);
      a.barredUntil = today + 90;
      step = nextAction(x.w.cfg, x.w, x.c);
      expect(step).toEqual({ rule: 0, kind: "liquidating", restartDay: today + 90 });
      a.status = "active";
      expect(nextAction(x.w.cfg, x.w, x.c)).toEqual({ rule: 0, kind: "liquidating", restartDay: today + x.w.cfg.insolvency.restartAfterDays });
    } finally {
      Object.assign(a, was);
      x.c.liquidatingSince = null;
    }
  });
});

describe("the action first", () => {
  const text = (root: MiniEl) => root.textContent;
  const before = (t: string, a: string, b: string) => {
    expect(t).toContain(a);
    expect(t).toContain(b);
    expect(t.indexOf(a), `${a} before ${b}`).toBeLessThan(t.indexOf(b));
  };

  it("the stopped sheet: the price, what the press takes and the button, then the closing day, then the long parts, none dropped", async () => {
    at(x, "stopped");
    cashTo(5_000);
    openFeeSheet("stopped");
    await withMiniDom(async (root) => {
      const t = await show(root, FeeSheet);
      const v = view();
      const cost = FEES.stoppedCost(usdc(v.next!.usd), fdPay(v.next!.fd));
      const button = byKey(root, "fees.payNow")[0]!.textContent;
      before(t, cost, FEES.payFromFd(fdPay(v.next!.fd)));
      before(t, FEES.payFromFd(fdPay(v.next!.fd)), button);
      before(t, button, "the company closes at the start of");
      for (const l of [FEES.foldStopped, FEES.foldRuns, FEES.foldClose]) before(t, "the company closes at the start of", l);
      for (const l of [FEES.stoppedWhat(true), FEES.stoppedRuns, FEES.tonightCovered(fdPay(draws().tonight!.fd)), ...closeLines(v)]) expect(t).toContain(l);
      expect(all(root).filter((e) => e.localName === "details").length).toBe(3);
      expect(faults(root)).toEqual([]);
    });
  });

  it("the closed sheet with the way back open: the price and Come back first", async () => {
    at(x, "closed");
    cashTo(5_000);
    openFeeSheet("closed");
    await withMiniDom(async (root) => {
      const t = await show(root, FeeSheet);
      const button = byKey(root, "fees.comeBack")[0]!.textContent;
      before(t, closedLine(view()), button);
      for (const l of [FEES.closedWhat, FEES.foldLost, FEES.foldBack, "It comes back on the free path"]) before(t, button, l);
      expect(faults(root)).toEqual([]);
    });
  });

  it("the stopped band: the price, the closing day, the pay button, and More opens the sheet", async () => {
    at(x, "stopped");
    cashTo(5_000);
    const { lines } = noticeWords(view(), x.c.name);
    expect(lines.length).toBe(2);
    await withMiniDom(async (root) => {
      const t = await show(root, FeeNotice);
      for (const l of [FEES.stoppedWhat(true), FEES.closeTakes, FEES.tonightCovered(fdPay(draws().tonight!.fd))]) expect(t).not.toContain(l);
      expect(byKey(root, "fees.payNow").length).toBe(1);
      press(byKey(root, "fees.more")[0]!);
      await settle();
      expect(text(root)).toContain(FEES.foldStopped);
    });
  });

  it("a bill close ahead and the cash short: Bring money in opens the places, while there is one", async () => {
    const b = x.g.brokerage!;
    at(x, "dueSoon");
    cashTo(20);
    cashTo(4_000, b);
    expect(moneySources(x.w, x.c).length).toBeGreaterThan(0);
    // Money is open here (a new company's first load keeps its other pages shut).
    S.tab = "money";
    await withMiniDom(async (root) => {
      expect(await show(root, FeeNotice)).toContain(FEES.shortNow(fdPay(draws().lacksFd)));
      expect(byKey(root, "fees.payWeek").length).toBe(0);
      const go = byKey(root, "fees.raise")[0]!;
      expect(go.textContent).toBe(FEES.bringMoney);
      expect(refusedFor(go)).toBeNull();
      press(go);
      await settle();
      expect(feesPageOpen()).toBe(true);
      expect(await show(root, FeesPage)).toContain(FEES.fromHead);
    });
  });

  it("a bill close ahead, the cash short and nothing to bring in: what a delivered load pays, and Find a load opens Loads", async () => {
    const b = x.g.brokerage!;
    const wallet = x.c.usd.wallet;
    at(x, "dueSoon");
    cashTo(20);
    cashTo(0, b);
    x.c.usd.wallet = 0;
    const exits = x.c.unstaking;
    x.c.unstaking = [];
    S.tab = "fleet";
    try {
      expect(moneySources(x.w, x.c)).toEqual([]);
      const pod = paidOnDelivery(x.w, x.c);
      const line = FEES.shortNow(fdPay(draws().lacksFd), FEES.haulPays(x.w.cfg.token.payment.enabled ? (pod?.share ?? 0) : 1, x.w.cfg.token.payment.cashNow.enabled));
      await withMiniDom(async (root) => {
        const t = await show(root, FeeNotice);
        expect(t).toContain(line);
        expect(t).not.toContain("bring money in");
        expect(byKey(root, "fees.raise").length).toBe(0);
        expect(refusedFor(byKey(root, "fees.payWeek")[0]!)).toContain("Not enough FD");
        expect(byKey(root, "fees.load")[0]!.textContent).toBe(FEES.findLoad);
        // A laptop's band has room for the Fees page's button too; a phone's holds two.
        expect(byKey(root, "fees.see").length).toBe(1);
        expect(faults(root)).toEqual([]);
        const media = window.matchMedia;
        window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as never;
        try {
          await show(root, FeeNotice);
          expect(byKey(root, "fees.see").length).toBe(0);
          expect(byKey(root, "fees.load").length).toBe(1);
        } finally {
          window.matchMedia = media;
        }
        await show(root, FeeNotice);
        press(byKey(root, "fees.load")[0]!);
        await settle();
        expect(S.tab).toBe("loads");
        cashTo(4_000, b);
        await show(root, FeeNotice);
        expect(byKey(root, "fees.load").length).toBe(0);
        cashTo(5_000);
        await show(root, FeeNotice);
        expect(byKey(root, "fees.load").length).toBe(0);
      });
      const less = "minus the trip's costs and, on a leased truck, the lessor's share.";
      expect(FEES.haulPays(1, true)).toBe(`A load delivered before then helps. It pays into the company's cash, ${less}`);
      expect(FEES.haulPays(0, true)).toBe(`A load delivered before then helps. It pays into the company's cash through its invoice, ${less} You can often cash an invoice the same day for a fee.`);
      expect(FEES.haulPays(0.5, false)).toBe(`A load helps if its pay comes in before then. It pays into the company's cash right away or through its invoice, ${less}`);
      expect(line).not.toContain("still time");
    } finally {
      x.c.unstaking = exits;
      x.c.usd.wallet = wallet;
    }
  });

  it("a dimmed fee button says why on a press; an open one doesn't", async () => {
    const wallet = x.c.usd.wallet;
    x.c.usd.wallet = 0;
    try {
      at(x, "stopped");
      cashTo(20);
      await withMiniDom(async (root) => {
        for (const part of [FeeNotice, FeesPage]) {
          S.tab = "money";
          openFees();
          await show(root, part);
          const pay = byKey(root, "fees.payNow")[0]!;
          expect(refusedFor(pay)).toContain("You don't have enough FD or dollars yet");
          expect(saysWhy(pay as never)).toBe(true);
        }
        cashTo(5_000);
        await show(root, FeeNotice);
        expect(saysWhy(byKey(root, "fees.payNow")[0]! as never)).toBe(false);
        at(x, "calm");
        cashTo(20);
        const t = await page(root);
        const shut = [...byKey(root, "fees.ahead"), ...byKey(root, "sale.file")];
        expect(shut.length).toBe(2);
        for (const e of shut) expect(saysWhy(e as never)).toBe(true);
        // Nothing light over a button shut for want of money.
        for (const joke of [FEES.aside, FEES.cashOnAside, FEES.aheadFullAside]) expect(t).not.toContain(joke);
      });
    } finally {
      x.c.usd.wallet = wallet;
    }
  });

  it("the wallet's way back names no FD price; one that takes FD does", () => {
    for (const s of [FEES.backFromWallet("$10.22"), FEES.backFromWalletDebt("$10.22"), FEES.payFromWallet("$5.00")]) expect(s).not.toContain("an FD");
    expect(FEES.backFromBoth("200", "$8.00", "$0.01")).toContain("at $0.01 an FD");
  });
});

describe("the help lines and Julia's notes on the fees", () => {
  it("say a press asks once, and that cash pays a bill by itself unless it is switched off", () => {
    const line = (k: string) => String((HELP as unknown as Record<string, (a: string) => string>)[k]!("$5.00"));
    expect(line("fees.payNow")).toContain("Asks you first");
    expect(line("fees.payWeek")).toContain("Asks you first");
    expect(SCREEN_NOTES.fees.first).toContain("paying it from the company's cash");
    expect(HELP).not.toHaveProperty("fees.buyBack");
  });
  it("the fees switched off draw none of it", async () => {
    const off = feesWorld(applyLevers(feesConfig(false), {}), 8_902, 2);
    try {
      await withMiniDom(async (root) => {
        for (const part of [FeeNotice, FeeCard, MoneyFrom, FeeSheet]) {
          draw(root, h(part as never, null));
          await settle();
          expect(root.childNodes.length).toBe(0);
        }
      });
      expect(off.g.act({ type: "set_fee_from_cash", on: false } as Action).ok).toBe(false);
    } finally {
      S.game = x.g as never;
    }
  }, 120_000);
});

import "./seed.js";
import { h } from "preact";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { applyAction, companyAccount, feeCredit, feeFdFor, feeState } from "@lanes/engine";
import { FEES } from "../src/copy-fees.js";
import { SALE } from "../src/copy-sale.js";
import { feeRefusal, feeView, noticeState, prepayPrice, prepayRoom, usdc, fdc } from "../src/feeview.js";
import { feed, order, refusalWords, S } from "../src/state.js";
import { closeFeeSheet, feeSheetOpen, FeeNotice, FeeSheet, feesPageOpen, openFees, closeFees, watchFees } from "../src/ui/FeeNotice.js";
import { FeeCard } from "../src/ui/FeeCard.js";
import { FeesPage } from "../src/ui/panels/Fees.js";
import { noTrucksOf } from "../src/notrucks.js";
import { at, feesConfig, feesWorld, storage, type FeesWorld } from "./fees-a-world.js";
import { all, draw, type MiniEl, press, settle, withMiniDom } from "./minidom.js";

/**
 * The fee screens of part A: the notice under the top bar in each state, its sheet, the card on Money, the Fees page, the
 * orders their buttons send, the words of a press refused for a fee, the feed's one line per change, and nothing at all
 * with the fees off. The states are put in place by hand (fees-a-world.ts at).
 */

const byKey = (root: MiniEl, key: string): MiniEl[] => all(root).filter((e) => e.getAttribute("data-help") === key);
const lastAct = (x: FeesWorld) => x.g.log.acts.at(-1)?.[1];

/** Sets the company's cash to `fd`, from the faucet or into a sink. */
function cashTo({ w, c }: FeesWorld, fd: number): void {
  const now = w.ledger.balance(companyAccount(c.id));
  if (fd > now) w.ledger.post(w.t, "faucet:test", companyAccount(c.id), fd - now, "test:cash");
  else if (fd < now) w.ledger.post(w.t, companyAccount(c.id), "sink:test", now - fd, "test:cash");
}

let x: FeesWorld;
beforeAll(() => {
  x = feesWorld(feesConfig(true));
}, 300_000);
afterEach(() => {
  closeFeeSheet();
  closeFees();
  S.game = x?.g as never;
  S.tab = "fleet";
});

describe("the fees off", () => {
  it("draws nothing and says nothing", async () => {
    const off = feesWorld(feesConfig(false), 7_001, 24);
    try {
      expect(noticeState(off.w, off.c)).toBe("none");
      expect(feeView(off.w, off.c)).toBeNull();
      await withMiniDom(async (root) => {
        for (const part of [FeeNotice, FeeCard, FeeSheet]) {
          draw(root, h(part, null));
          await settle();
          expect(root.childNodes.length, part.name).toBe(0);
        }
      });
      const before = feed(off.g).ticker.length;
      watchFees(off.g);
      off.g.stepHour();
      watchFees(off.g);
      expect(feed(off.g).ticker.length).toBe(before);
      expect(feeSheetOpen()).toBeNull();
    } finally {
      S.game = x.g as never;
    }
  }, 120_000);
});

describe("the notice, the card and the sheet", () => {
  it("a new company: no band, and the card says calmly when the first bill comes and what it is", async () => {
    at(x, "calm");
    expect(feeView(x.w, x.c)!.first).toBe(true);
    await withMiniDom(async (root) => {
      draw(root, h("div", null, h(FeeNotice, null)));
      await settle();
      expect(root.textContent).toBe("");
      draw(root, h(FeeCard, null));
      await settle();
      const t = root.textContent;
      expect(t).toContain("Your first weekly fee comes");
      expect(t).toContain(usdc(x.w.cfg.token.fees.weekUsd));
      expect(byKey(root, "fees.card").length).toBe(1);
    });
  });

  it("coming due: a calm band whose main button pays a week ahead", async () => {
    at(x, "coming");
    expect(noticeState(x.w, x.c)).toBe("coming");
    await withMiniDom(async (root) => {
      draw(root, h(FeeNotice, null));
      await settle();
      expect(root.textContent).toContain(FEES.comingHead);
      const pay = byKey(root, "fees.payWeek");
      expect(pay.length).toBe(1);
      const p = prepayPrice(x.w, x.c, 1);
      expect(pay[0]!.textContent).toBe(FEES.payWeek(usdc(p.usd), fdc(p.fd)));
      press(pay[0]!);
      await settle();
      expect(root.textContent, "asks once, and says what the launch ends").toContain(FEES.aheadEnds);
      press(byKey(root, "twotap.go")[0]!);
      await settle();
      expect(lastAct(x)).toEqual({ type: "pay_fee", in: "fd", prepayWeeks: 1 });
      expect(feeCredit(x.w, x.c)!.usd).toBeCloseTo(x.w.cfg.token.fees.weekUsd, 2);
      expect(noticeState(x.w, x.c)).toBe("calm");
    });
  });

  it("due soon and short of cash: larger, with the time left in game days, and the same pay-a-week-ahead button", async () => {
    at(x, "dueSoon");
    cashTo(x, 0);
    expect(feeState(x.w, x.c)).toBe("dueSoon");
    await withMiniDom(async (root) => {
      draw(root, h(FeeNotice, null));
      await settle();
      const t = root.textContent;
      expect(t).toMatch(/Weekly fee due in 1 day/);
      expect(byKey(root, "fees.payWeek").length).toBe(1);
      expect(all(root).some((e) => (e.getAttribute("class") ?? "").includes("fee-dueSoon"))).toBe(true);
      // Covered by the cash it is taken from, the same day stays calm.
      cashTo(x, 5_000);
      draw(root, h("div", null, h(FeeNotice, null)));
      await settle();
      expect(root.textContent).toContain(FEES.coveredNow);
      expect(all(root).some((e) => (e.getAttribute("class") ?? "").includes("fee-dueSoon"))).toBe(false);
    });
  });

  it("stopped: says what is stopped, the cost in dollars and FD and the day it closes; Pay now asks once and pays it", async () => {
    at(x, "stopped");
    cashTo(x, 5_000);
    const v = feeView(x.w, x.c)!;
    expect(v.state).toBe("stopped");
    await withMiniDom(async (root) => {
      draw(root, h(FeeNotice, null));
      await settle();
      const t = root.textContent;
      expect(t).toContain(FEES.stoppedHead);
      for (const l of [FEES.stoppedWhat(false), FEES.stoppedRuns]) expect(t, "what is stopped and what still runs are the sheet's to say").not.toContain(l);
      expect(byKey(root, "fees.more").length).toBe(1);
      expect(t).toContain(FEES.stoppedCost(usdc(v.next!.usd), fdc(feeFdFor(x.w, v.next!.usd))));
      expect(t).toContain("the company closes at the start of");
      expect(all(root).some((e) => e.getAttribute("role") === "alert")).toBe(true);
      const pay = byKey(root, "fees.payNow");
      expect(pay.length).toBe(1);
      press(pay[0]!);
      await settle();
      expect(root.textContent).toContain(FEES.payAsk(usdc(v.next!.usd), FEES.payFromFd(fdc(v.next!.fd))));
      press(byKey(root, "twotap.go")[0]!);
      await settle();
      expect(lastAct(x)).toEqual({ type: "pay_fee", in: "fd" });
      expect(noticeState(x.w, x.c)).not.toBe("stopped");
    });
  });

  it("closed: the band names the comeback price, and its button sends the comeback", async () => {
    at(x, "closed");
    const v = feeView(x.w, x.c)!;
    expect(v.state).toBe("closed");
    expect(v.comeback!.usd).toBeGreaterThan(2 * x.w.cfg.token.fees.weekUsd - 0.01);
    expect(v.comeback!.now).toBe(true);
    await withMiniDom(async (root) => {
      draw(root, h(FeeNotice, null));
      await settle();
      expect(root.textContent).toContain(FEES.closedHead(x.c.name));
      expect(root.textContent).toContain(usdc(v.comeback!.usd));
      expect(byKey(root, "fees.comeBack").length).toBe(1);
    });
    at(x, "calm");
  });

  it("being liquidated: what coming back will cost and from when, and no button until it may", async () => {
    at(x, "winding");
    const v = feeView(x.w, x.c)!;
    expect(v.state).toBe("closed");
    expect(v.comeback!.now).toBe(false);
    expect(v.comeback!.day).toBeGreaterThan(Math.floor(x.w.t / x.w.cfg.time.gameMinutesPerDay));
    await withMiniDom(async (root) => {
      draw(root, h(FeeNotice, null));
      await settle();
      expect(root.textContent).toContain(usdc(v.comeback!.usd));
      expect(root.textContent).toContain("at the soonest");
      expect(byKey(root, "fees.comeBack").length).toBe(0);
      S.tab = "money";
      openFees();
      draw(root, h(FeesPage, null));
      await settle();
      expect(root.textContent).toContain("The way back opens");
      expect(byKey(root, "fees.comeBack").length).toBe(0);
    });
    // Trucks and What now? say it closed for fees, never that it starts again on a lease by itself.
    expect(noTrucksOf(x.w, x.c, 0)).toEqual({ kind: "fees" });
    at(x, "calm");
  });

  it("the sheet says a stop once, with Pay now and a Close", async () => {
    await withMiniDom(async (root) => {
      at(x, "calm");
      x.g.stepHour();
      watchFees(x.g);
      expect(feeSheetOpen()).toBeNull();
      at(x, "stopped");
      x.g.stepHour();
      watchFees(x.g);
      expect(feeSheetOpen()).toBe("stopped");
      draw(root, h(FeeSheet, null));
      await settle();
      expect(byKey(root, "back.close").length).toBe(1);
      expect(byKey(root, "fees.payNow").length).toBe(1);
      expect(byKey(root, "fees.see").length).toBe(1);
      closeFeeSheet();
      for (let i = 0; i < 3; i++) {
        x.g.stepHour();
        watchFees(x.g);
      }
      expect(feeSheetOpen(), "not again while it stands").toBeNull();
    });
    at(x, "calm");
    x.g.stepHour();
    watchFees(x.g);
  });

  it("the feed: one line per change of state, none while it stands, and the tab's mark while due soon or stopped", async () => {
    await withMiniDom(async () => {
      const doc = document as unknown as { title: string };
      doc.title = "LANES";
      at(x, "calm");
      x.g.stepHour();
      watchFees(x.g);
      const lines = () => feed(x.g).ticker.filter((l) => l.key === "fees:state").map((l) => l.text);
      at(x, "dueSoon");
      cashTo(x, 0);
      x.g.stepHour();
      watchFees(x.g);
      expect(lines()[0]).toContain("falls due in");
      expect(doc.title.startsWith("(!) ")).toBe(true);
      const n = feed(x.g).ticker.length;
      for (let i = 0; i < 3; i++) {
        x.g.stepHour();
        watchFees(x.g);
      }
      expect(feed(x.g).ticker.length).toBe(n);
      at(x, "stopped");
      x.g.stepHour();
      watchFees(x.g);
      expect(lines()).toEqual([FEES.feedStopped(usdc(x.w.cfg.token.fees.weekUsd))]);
      at(x, "calm");
      x.g.stepHour();
      watchFees(x.g);
      expect(lines()).toEqual([FEES.feedPaid]);
      expect(doc.title).toBe("LANES");
    });
  });
});

describe("a press refused for a fee", () => {
  it("is said in Julia's words, pointing at Pay now on the band", async () => {
    at(x, "stopped");
    const t = x.g.w.trucksByCompany.get(x.c.id)![0]!;
    const raw = applyAction(x.w, x.c.id, { type: "park_truck", truckId: t.id });
    expect(raw).toEqual({ ok: false, reason: "a fee is due: pay it first" });
    expect(refusalWords(raw.ok ? "" : raw.reason)).toBe(FEES.refused);
    const r = await order({ type: "park_truck", truckId: t.id }, "parked");
    expect(r).toEqual({ ok: false, reason: FEES.refused });
    expect(feeRefusal("not enough FD")).toBeNull();
    expect(refusalWords("not enough FD")).toBe("Not enough FD");
    at(x, "calm");
  });
});

describe("the Fees page", () => {
  it("opens from the card, lays out the bill, and Back closes it", async () => {
    at(x, "coming");
    storage();
    await withMiniDom(async (root) => {
      S.tab = "money";
      draw(root, h(FeeCard, null));
      await settle();
      press(byKey(root, "fees.card")[0]!);
      expect(feesPageOpen()).toBe(true);
      draw(root, h(FeesPage, null));
      await settle();
      const t = root.textContent;
      for (const head of [FEES.billHead, FEES.dueHead, FEES.creditHead, FEES.aheadHead, SALE.fileTitle, FEES.whereHead, FEES.stepsHead]) expect(t).toContain(head);
      expect(t).toContain(FEES.billBase(x.w.cfg.token.fees.includedTrucks));
      expect(byKey(root, "back.back").length).toBe(1);
      closeFees();
      expect(feesPageOpen()).toBe(false);
    });
    at(x, "calm");
  });

  it("pays ahead the weeks picked, after asking once", async () => {
    at(x, "calm");
    const room = prepayRoom(x.w, x.c);
    expect(room).toBe(x.w.cfg.token.fees.prepay.maxWeeks);
    cashTo(x, 5_000);
    await withMiniDom(async (root) => {
      S.tab = "money";
      openFees();
      draw(root, h(FeesPage, null));
      await settle();
      const sel = byKey(root, "fees.weeks")[0]!;
      expect(all(sel).filter((e) => e.localName === "option").length).toBe(room);
      (sel as unknown as { value: string }).value = "3";
      press(sel, "change");
      await settle();
      const go = byKey(root, "fees.ahead")[0]!;
      const p = prepayPrice(x.w, x.c, 3);
      expect(go.textContent).toBe(FEES.aheadButton(3, usdc(p.usd), fdc(p.fd)));
      press(go);
      await settle();
      const yes = byKey(root, "twotap.go")[0]!;
      expect(yes, "asks once").toBeTruthy();
      press(yes);
      await settle();
      expect(lastAct(x)).toEqual({ type: "pay_fee", in: "fd", prepayWeeks: 3 });
      expect(feeCredit(x.w, x.c)!.weeks).toBe(3);
    });
    at(x, "calm");
  });

  it("a closed company: its weeks left unpaid with interest, and the way back", async () => {
    at(x, "closed");
    await withMiniDom(async (root) => {
      S.tab = "money";
      openFees();
      draw(root, h(FeesPage, null));
      await settle();
      expect(root.textContent).toContain(FEES.unpaidHead);
      expect(root.textContent.match(/Due [A-Z][a-z]{2} /g)?.length).toBe(2);
      expect(byKey(root, "fees.comeBack").length).toBe(1);
    });
    at(x, "calm");
  });
});

describe("paying ahead's price", () => {
  it("takes the discount only from discountFromWeeks on, and the page says from how many", async () => {
    const y = feesWorld(feesConfig(true, { discountFromWeeks: 4 }), 7_002, 24);
    try {
      at(y, "calm");
      const k = y.w.cfg.token.fees;
      const one = prepayPrice(y.w, y.c, 1);
      const four = prepayPrice(y.w, y.c, 4);
      expect(one).toMatchObject({ off: false, usd: k.weekUsd });
      expect(four.off).toBe(true);
      expect(four.usd).toBeCloseTo(4 * k.weekUsd * (1 - k.prepay.discountPct / 100), 2);
      await withMiniDom(async (root) => {
        S.tab = "money";
        openFees();
        draw(root, h(FeesPage, null));
        await settle();
        expect(root.textContent).toContain(FEES.aheadFrom(`${k.prepay.discountPct}%`, 4));
      });
    } finally {
      closeFees();
      S.game = x.g as never;
    }
  }, 120_000);

  it("offers dollars beside FD only where the world takes both", async () => {
    const y = feesWorld(feesConfig(true, {}, "either"), 7_003, 24);
    try {
      at(y, "stopped");
      await withMiniDom(async (root) => {
        draw(root, h(FeeNotice, null));
        await settle();
        expect(byKey(root, "fees.payNow").length).toBe(1);
        expect(byKey(root, "fees.payNowUsd").length).toBe(1);
      });
      at(x, "stopped");
      S.game = x.g as never;
      await withMiniDom(async (root) => {
        draw(root, h(FeeNotice, null));
        await settle();
        expect(byKey(root, "fees.payNowUsd").length).toBe(0);
      });
    } finally {
      at(x, "calm");
      S.game = x.g as never;
    }
  }, 120_000);
});

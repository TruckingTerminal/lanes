import "./seed.js";
import { h } from "preact";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { applyLevers } from "@lanes/config";
import { applyAction, encodeWorld, decodeWorld, feeFdFor, feeWeekDays, PERMANENT_BAR, proPriceUsd, proStatus, type World } from "@lanes/engine";
import { PRO, PRO_PARTS, type ProPart } from "../src/copy-pro.js";
import { FEES } from "../src/copy-fees.js";
import { fdPay, leftWords, usdc } from "../src/feeview.js";
import { GAME_CONFIG, newWorld } from "../src/game.js";
import { HELP_PRO } from "../src/help/pro.js";
import { helpLine } from "../src/helplines.js";
import { PRO_ORDER, proNow, proShown, proShut, proView, startOf } from "../src/pro/gate.js";
import { recorderOf } from "../src/pro/recorder.js";
import { openSchool, schoolOpen } from "../src/school/run.js";
import { S } from "../src/state.js";
import { LockedRow } from "../src/ui/pro/LockedRow.js";
import { ProFold } from "../src/ui/pro/ProFold.js";
import { ProPage } from "../src/ui/pro/ProPage.js";
import { ProPlate } from "../src/ui/pro/ProPlate.js";
import { closePro, openPro, proOpenedFrom, proPageOpen } from "../src/ui/pro/route.js";
import { ConfirmSheet } from "../src/ui/Confirm.js";
import { closeFees, feesOpenedFrom, feesPageOpen, openFees } from "../src/ui/FeeNotice.js";
import { RackBody } from "../src/ui/Rack.js";
import { at, browserBits, cashOf, cashTo, PRO_ON, proWorld, putAway, setSwitch, stand, type FeesWorld } from "./pro-world.js";
import { all, draw, type MiniEl, paperCanvas, press, settle, withMiniDom } from "./minidom.js";

/**
 * LANES Pro's first page round: when Pro shows, the Pro page in each state a company can be in, its price against what the
 * order takes, the press that asks first, the reasons a week can't be paid for against the engine's own, a test world's
 * switch, the way in and back, and the plate, the locked row and the fold later screens use.
 */
let x: FeesWorld;
beforeAll(() => {
  browserBits();
  x = proWorld();
  x.c.firstHandBidDay = 0;
}, 240_000);
afterEach(() => {
  S.game = x.g as never;
  setSwitch(x.w, true);
  at(x, "calm");
  stand(x, "lapsed");
  cashTo(x.w, x.c, 20_000);
  putAway();
});

const text = (root: MiniEl): string => root.textContent.replace(/\s+/g, " ");
const byKey = (root: MiniEl, key: string): MiniEl | undefined => all(root).find((e) => e.getAttribute("data-help") === key && ["button", "input", "summary"].includes(e.localName));
const page = (root: MiniEl, parts?: readonly ProPart[]) => (S.tab = "money", draw(root, h(ProPage, parts ? { parts } : null)));
const copyOf = (w: World): World => decodeWorld(encodeWorld(w), { cfg: w.cfg, net: w.net, feeds: w.feeds }).w;
const DAY = 1440;
/** The time left to the start of the day `days` from today, as the page says it. */
const daysLeft = (days: number): string => leftWords((today() + days) * DAY - x.w.t, null, DAY);
const today = () => Math.floor(x.w.t / DAY);
/** The paragraphs under "Your Pro". */
const stands = (root: MiniEl): string[] => {
  const card = all(root).find((e) => (e.getAttribute("class") ?? "").split(" ").includes("card") && (e.textContent ?? "").startsWith(PRO.standHead))!;
  return all(card).filter((e) => e.localName === "p").map((e) => e.textContent ?? "");
};

describe("when Pro shows", () => {
  it("in a test world this page runs, with the switch on; not with it off, and not in any other world", () => {
    expect(proShown(x.w)).toBe(true);
    setSwitch(x.w, false);
    expect([proShown(x.w), proNow(x.w, x.c), proView(x.w, x.c)]).toEqual([false, false, null]);
    const shared = newWorld(7, PRO_ON, "shared");
    expect(proShown(shared)).toBe(false);
  }, 120_000);

  it("the company it is founded with has its first week included", () => {
    const y = proWorld(7_118);
    expect(proView(y.w, y.c)).toMatchObject({ active: true, how: "trial", hand: true });
    S.game = x.g as never;
  }, 120_000);

  it("a company has it while it is active, its brokerage with it, and a company that isn't there never", () => {
    stand(x, "paid");
    expect([proNow(x.w, x.c), proNow(x.w, null)]).toEqual([true, false]);
    stand(x, "lapsed");
    expect(proNow(x.w, x.c)).toBe(false);
  });
});

describe("the Pro page", () => {
  const states = [
    ["trial", "Pro, trial", () => PRO.trial(startOf(today() + 9), daysLeft(9))],
    ["paid", "Pro", () => PRO.paid(startOf(today() + 9), daysLeft(9))],
    ["handOn", "Pro, test", () => PRO.byHand],
    ["lapsed", null, () => PRO.lapsed(startOf(today() - 1))],
    ["lapsedPaid", null, () => PRO.lapsed(startOf(today() - 1))],
    ["handOff", null, () => PRO.offByHand],
    ["never", null, () => PRO.never],
  ] as const;
  for (const [s, plate, line] of states) {
    it(`${s}: what Pro is, what is in it today, where the company stands, and the price`, async () => {
      stand(x, s);
      await withMiniDom(async (root) => {
        page(root);
        await settle();
        const t = text(root);
        for (const l of [PRO.name, PRO.lead, PRO.fair, PRO.late, PRO.hand, line()]) expect(t, l).toContain(l);
        const plates = all(root).filter((e) => (e.getAttribute("class") ?? "").includes("pro-plate"));
        expect(plates.map((e) => e.textContent)).toEqual(plate === null ? [] : [plate]);
        for (const p of PRO_PARTS) expect(t.includes(p.what), p.id).toBe(p.ready);
        // What is always free is said once Pro is off; that the record goes on, and what the quiet rows say, only where it once was on.
        expect(stands(root)).toEqual(plate !== null ? [line()] : s === "never" ? [PRO.never, PRO.free] : [line(), PRO.ended, `${PRO.free} ${PRO.freeRows}`]);
        expect(t.includes(PRO.aside)).toBe(plate !== null);
        expect(t).toContain(usdc(proPriceUsd(x.w)));
        expect(t).toContain(PRO.fd(fdPay(feeFdFor(x.w, proPriceUsd(x.w)))));
      });
    });
  }

  it("lists the parts marked ready and no other, and says three paragraphs once Pro ends, however many parts there are", async () => {
    for (const ready of [["report", "lot"], PRO_PARTS.map((p) => p.id)]) {
      const some = PRO_PARTS.map((p) => ({ ...p, ready: ready.includes(p.id) }));
      await withMiniDom(async (root) => {
        stand(x, "lapsed");
        page(root, some);
        await settle();
        const t = text(root);
        for (const p of some) expect(t.includes(p.what), p.id).toBe(p.ready);
        expect(stands(root)).toEqual([
          PRO.lapsed(startOf(today() - 1)),
          `Everything under "What's in Pro" below is in Pro. Your company's record keeps being written in the meantime.`,
          "Seeing your bills, every price, the public numbers and your three rivals is always free, and so is my help. Every screen keeps its free part, and the quiet row on it says what that is.",
        ]);
        // The list it points to is under it, by the name it gives.
        expect(t.indexOf(PRO.partsHead, t.indexOf(PRO.ended) + PRO.ended.length)).toBeGreaterThan(0);
      });
    }
  });

  it("the record keeps being written while the company is without Pro", () => {
    const y = proWorld(7_119);
    try {
      for (const s of ["lapsed", "handOff", "never"] as const) {
        stand(y, s);
        const own = recorderOf(y.w)!.own.get(y.c.id)!;
        const had = [own.cash.length, own.truckDays.length];
        for (let h0 = 0; h0 < 48; h0++) y.g.stepHour();
        expect(proNow(y.w, y.c)).toBe(false);
        expect([own.cash.length, own.truckDays.length].every((n, i) => n > had[i]!), s).toBe(true);
      }
    } finally {
      S.game = x.g as never;
    }
  }, 120_000);

  it("the switch is there only in a world made with it", async () => {
    await withMiniDom(async (root) => {
      const had = x.w.test;
      delete (x.w as { test?: boolean }).test;
      page(root);
      await settle();
      expect(byKey(root, "pro.hand")).toBeUndefined();
      x.w.test = had;
    });
  });
});

describe("paying for a week", () => {
  it("asks first, naming the cost and the day it ends; then takes the price shown, to the cent, and ends on the day named", async () => {
    stand(x, "lapsed");
    await withMiniDom(async (root) => {
      (document as unknown as { body: MiniEl }).body = root;
      const v = proView(x.w, x.c)!;
      expect(v).toMatchObject({ shut: null, usd: proPriceUsd(x.w), fd: feeFdFor(x.w, proPriceUsd(x.w)) });
      S.tab = "money";
      draw(root, h("div", null, h(ProPage, null), h(ConfirmSheet, null)));
      await settle();
      const fd = fdPay(v.fd);
      const end = startOf(v.buysToDay);
      expect(text(root)).toContain(PRO.buysTo(end));
      const btn = byKey(root, "pro.pay")!;
      expect(btn.textContent).toBe(PRO.pay(fd));
      expect(helpLine("pro.pay", btn.getAttribute("data-help-arg")!)).toContain(`it pays ${fd} FD from the company's cash for this week.`);
      const before = cashOf(x.w, x.c);
      press(btn);
      await settle();
      expect(cashOf(x.w, x.c)).toBe(before);
      const asked = text(root);
      for (const l of ["Pay for this week of Pro?", PRO.askCost(usdc(v.usd), fd), PRO.askDoes(end), PRO.askRisk]) expect(asked, l).toContain(l);
      S.confirm = { ...S.confirm!, openedAt: performance.now() - 5_000 };
      draw(root, h("div", null, h(ProPage, null), h(ConfirmSheet, null)));
      await settle();
      const go = byKey(root, "confirm.go")!;
      expect(go.textContent).toBe(PRO.askGo(fd));
      press(go, "pointerdown");
      press(go);
      await settle();
      expect(before - cashOf(x.w, x.c)).toBeCloseTo(v.fd, 6);
      expect(proStatus(x.w, x.c)).toEqual({ active: true, kind: "paid", paidThrough: v.buysToDay * DAY, endsDay: v.buysToDay });
      expect(S.toast?.text).toBe(PRO.paidFor(end));
      // The same week again: shut, with the reason beside it.
      draw(root, h("div", null, h(ProPage, null)));
      await settle();
      expect(byKey(root, "pro.pay")!.getAttribute("aria-disabled")).toBe("true");
      expect(text(root)).toContain(PRO.whyPaid(end));
      expect(text(root)).not.toContain(PRO.buysTo(end));
    });
  });

  it("with the brokerage in view the question counts the carrier's cash, and the carrier pays", async () => {
    await withMiniDom(async (root) => {
      const bro = { ...x.c, id: 999_999, name: "Mesa Logistics", role: "broker", human: true, partnerId: x.c.id };
      S.game = { kind: "test", w: x.w, carrier: x.c, player: bro, brokerage: bro, inView: "brokerage", broken: null } as never;
      page(root);
      await settle();
      press(byKey(root, "pro.pay")!);
      const v = proView(x.w, x.c)!;
      expect(S.confirm).toMatchObject({ costFd: null, costLine: PRO.askCostCarrier(usdc(v.usd), fdPay(v.fd), x.c.name, fdPay(cashOf(x.w, x.c) - v.fd)) });
    });
  });

  it("pressed with a brokerage in view, the order goes out as the carrier's: the carrier pays what the sheet said, and the brokerage nothing", async () => {
    const y = proWorld(7_119);
    y.c.firstHandBidDay = 0;
    cashTo(y.w, y.c, 200_000);
    if (y.w.ladder) y.w.ladder.brokerage = Math.floor(y.w.t / DAY);
    expect(y.g.act({ type: "form_brokerage", name: "Mesa Logistics", capitalFd: 100_000 }, "carrier")).toEqual({ ok: true });
    stand(y, "lapsed");
    const bro = y.g.brokerage!;
    y.g.inView = "brokerage" as never;
    expect(y.g.player).toBe(bro);
    await withMiniDom(async (root) => {
      (document as unknown as { body: MiniEl }).body = root;
      S.tab = "money";
      const show = async () => (draw(root, h("div", null, h(ProPage, null), h(ConfirmSheet, null))), await settle());
      await show();
      const v = proView(y.w, y.c)!;
      const had = [cashOf(y.w, y.c), cashOf(y.w, bro)] as const;
      press(byKey(root, "pro.pay")!);
      S.confirm = { ...S.confirm!, openedAt: performance.now() - 5_000 };
      await show();
      expect(text(root)).toContain(PRO.askCostCarrier(usdc(v.usd), fdPay(v.fd), y.c.name, fdPay(had[0] - v.fd)));
      const go = byKey(root, "confirm.go")!;
      press(go, "pointerdown");
      press(go);
      await settle();
      expect(S.toast?.text).toBe(PRO.paidFor(startOf(v.buysToDay)));
      expect(had[0] - cashOf(y.w, y.c)).toBeCloseTo(v.fd, 6);
      expect(cashOf(y.w, bro)).toBe(had[1]);
      expect(proStatus(y.w, y.c)?.kind).toBe("paid");
    });
  }, 120_000);

  it("nothing is paid when the week turned, the cost moved or a fee came due while the question was open", async () => {
    await withMiniDom(async (root) => {
      page(root);
      await settle();
      const open = async () => {
        page(root);
        await settle();
        press(byKey(root, "pro.pay")!);
        const run = S.confirm!.run;
        S.confirm = null;
        return async () => (run(), await settle());
      };
      const before = cashOf(x.w, x.c);
      let run = await open();
      at(x, "stopped");
      await run();
      expect([cashOf(x.w, x.c), S.toast?.text]).toEqual([before, PRO.whyDue]);
      at(x, "calm");
      run = await open();
      x.w.fees!.co[x.c.id]!.next += 28;
      await run();
      expect([cashOf(x.w, x.c), S.toast?.text]).toEqual([before, PRO.weekTurned]);
      const had = x.w.cfg;
      run = await open();
      x.w.cfg = applyLevers(had, { "token.pro.weekUsd": 6 });
      await run();
      x.w.cfg = had;
      expect([cashOf(x.w, x.c), S.toast?.text]).toEqual([before, PRO.priceMoved]);
      expect(proNow(x.w, x.c)).toBe(false);
    });
  });
});

describe("why a week can't be paid for", () => {
  const cases: [string, () => void, () => string, string | null][] = [
    ["too little cash", () => cashTo(x.w, x.c, 3.25), () => PRO.whyShort(fdPay(feeFdFor(x.w, proPriceUsd(x.w))), "3.25"), "not enough FD"],
    ["being wound up for its debts", () => void (x.c.liquidatingSince = today()), () => PRO.whyWindUp, "the company is being liquidated: filing its authority or buying Pro has to wait for its restart"],
    [
      "barred for good",
      () => {
        x.c.liquidatingSince = today();
        x.c.authority.status = "revoked";
        x.c.authority.barredUntil = PERMANENT_BAR;
      },
      () => PRO.whyBarred,
      "the company is barred for good: it can't file its authority or buy Pro",
    ],
    // The page's own: the engine would take the order, and do more than the button says.
    ["the included week", () => stand(x, "trial"), () => PRO.whyTrial(startOf(today() + 9)), null],
    ["a week paid already", () => stand(x, "paid"), () => PRO.whyPaid(startOf(today() + 9)), null],
    ["Pro on by hand", () => stand(x, "handOn"), () => PRO.whyByHand, null],
    ["stopped for a fee", () => at(x, "stopped"), () => PRO.whyDue, null],
    ["closed for fees, the liquidation running", () => at(x, "winding"), () => PRO.whyClosed, null],
    ["closed for fees", () => at(x, "closed"), () => PRO.whyClosed, null],
    // Closed for fees with its authority barred for good before that: it can't come back, and isn't told it can.
    ["closed for fees and barred for good", () => (at(x, "closed"), void (x.w.fees!.co[x.c.id]!.bar = PERMANENT_BAR)), () => PRO.whyBarred, null],
  ];
  for (const [name, put, say, engine] of cases) {
    it(`${name}: the button is shut and the reason stands beside it${engine ? ", and the engine refuses it for that reason" : ""}`, async () => {
      const bar = x.c.authority.barredUntil;
      put();
      try {
        expect(proShut(x.w, x.c)).toEqual({ engine, say: say() });
        if (engine) expect(applyAction(x.w, x.c.id, PRO_ORDER.week())).toEqual({ ok: false, reason: engine });
        await withMiniDom(async (root) => {
          page(root);
          await settle();
          const btn = byKey(root, "pro.pay")!;
          expect(btn.getAttribute("aria-disabled")).toBe("true");
          expect(btn.getAttribute("data-help-shut")).toBe(say());
          expect(text(root)).toContain(say());
          if (say() === PRO.whyBarred) expect(text(root)).not.toMatch(/start it again|bring it back|once it restarts/);
          press(btn);
          expect(S.confirm).toBeNull();
        });
      } finally {
        x.c.authority.barredUntil = bar;
      }
    });
  }

  it("FD without a price: no FD figure, and the button shut, as the engine refuses it", async () => {
    const had = x.w.cfg;
    x.w.cfg = applyLevers(had, { "token.fees.betaPriceUsd": 0, "token.launch.auction.enabled": false, "token.catalogue.usdWindow.referencePriceUsd": 0, "token.launch.priceUsd": 0 });
    try {
      expect(proShut(x.w, x.c)).toEqual({ engine: "FD has no dollar price right now", say: PRO.whyNoPrice });
      expect(applyAction(x.w, x.c.id, PRO_ORDER.week())).toEqual({ ok: false, reason: "FD has no dollar price right now" });
      await withMiniDom(async (root) => {
        page(root);
        await settle();
        expect(text(root)).toContain(PRO.whyNoPrice);
        expect(text(root)).not.toContain(PRO.costFd);
        expect(byKey(root, "pro.pay")!.textContent).toBe(PRO.payNoPrice);
      });
    } finally {
      x.w.cfg = had;
    }
  });

  it("open wherever the engine takes it and it does only that: the order on a copy of the world", () => {
    stand(x, "lapsed");
    expect(proShut(x.w, x.c)).toBeNull();
    const w = copyOf(x.w);
    expect(applyAction(w, x.c.id, PRO_ORDER.week())).toEqual({ ok: true });
    expect(proStatus(w, w.companies[x.c.id - 1]!)?.kind).toBe("paid");
    expect(proNow(x.w, x.c)).toBe(false);
  });
});

describe("a test world's switch", () => {
  it("flips Pro on and off for free, and says that it ends a week the company has", async () => {
    const before = cashOf(x.w, x.c);
    await withMiniDom(async (root) => {
      const flip = async (on: boolean) => {
        const box = byKey(root, "pro.hand")!;
        (box as unknown as { checked: boolean }).checked = on;
        press(box, "change");
        await settle();
        page(root);
        await settle();
      };
      page(root);
      await settle();
      expect(text(root)).not.toContain(PRO.handEnds);
      await flip(true);
      expect(proView(x.w, x.c)).toMatchObject({ active: true, how: "test", endsDay: null });
      expect([S.toast?.text, text(root).includes(PRO.byHand)]).toEqual([PRO.handOn, true]);
      await flip(false);
      expect(proView(x.w, x.c)).toMatchObject({ active: false, how: "test" });
      expect(S.toast?.text).toBe(PRO.handOff);
      stand(x, "paid");
      page(root);
      await settle();
      expect(text(root)).toContain(PRO.handEnds);
      expect(PRO.handEnds).toContain("a week you paid for isn't refunded");
      // The switch is named for what it turns on: it stands on in a week that is included or paid for too.
      expect(text(root)).toContain(`${PRO.handHead}LANES Pro`);
    });
    expect(cashOf(x.w, x.c)).toBe(before);
  });
});

describe("the way in and back", () => {
  it("an inner page of Money, and Back goes to the screen it was opened from", async () => {
    await withMiniDom(async (root) => {
      paperCanvas();
      for (const tab of ["more", "fleet", "money"] as const) {
        S.tab = tab;
        openPro();
        expect([S.tab, proPageOpen(), proOpenedFrom().tab]).toEqual(["money", true, tab]);
        draw(root, h(RackBody, null));
        await settle();
        expect(text(root)).toContain(PRO.lead);
        const back = all(root).filter((e) => (e.getAttribute("class") ?? "").includes("backbtn"));
        expect(back.length).toBe(1);
        closePro();
        expect([S.tab, proPageOpen()]).toEqual([tab, false]);
      }
    });
  });

  it("from the Fees page back to it; and the Fees page opened from the Pro page takes its place", () => {
    S.tab = "money";
    openFees();
    openPro();
    expect([proPageOpen(), feesPageOpen(), proOpenedFrom().fees]).toEqual([true, false, "money"]);
    closePro();
    expect([proPageOpen(), feesPageOpen()]).toEqual([false, true]);
    closeFees();
    openPro();
    openFees();
    expect(feesPageOpen()).toBe(true);
  });

  it("the Fees page keeps its own way back over a visit to the Pro page", () => {
    S.tab = "fleet";
    openFees();
    openPro();
    expect([proPageOpen(), proOpenedFrom().fees]).toEqual([true, "fleet"]);
    closePro();
    expect([feesPageOpen(), feesOpenedFrom()]).toEqual([true, "fleet"]);
    closeFees();
    expect([S.tab, feesPageOpen(), proPageOpen()]).toEqual(["fleet", false, false]);
  });

  it("the school's list, which stands over the panel, closes as the page opens", () => {
    stand(x, "lapsed");
    S.tab = "more";
    openSchool();
    expect(schoolOpen()).toBe(true);
    openPro();
    expect([schoolOpen(), proPageOpen()]).toEqual([false, true]);
    putAway();
  });

  it("before the first load Money is shut: the press says so and opens nothing", async () => {
    const had = x.c.firstHandBidDay;
    x.c.firstHandBidDay = null as never;
    try {
      S.tab = "fleet";
      S.toast = null;
      await withMiniDom(() => openPro());
      expect([S.tab, proPageOpen()]).toEqual(["fleet", false]);
      expect(S.toast).not.toBeNull();
    } finally {
      x.c.firstHandBidDay = had;
    }
  });
});

describe("the pieces later screens use", () => {
  it("the plate says Pro in words", async () => {
    await withMiniDom((root) => {
      draw(root, h("div", null, h(ProPlate, null), h(ProPlate, { how: "trial" }), h(ProPlate, { how: "test" })));
      expect(root.textContent).toBe("ProPro, trialPro, test");
    });
  });

  it("the locked row: one line, the plate and See Pro, which opens the Pro page and comes back to the row's screen", async () => {
    await withMiniDom(async (root) => {
      S.tab = "money";
      draw(root, h(LockedRow, { k: "months", line: "Older months are in Pro." }));
      await settle();
      expect(text(root)).toBe("Older months are in Pro.ProSee Pro");
      expect(all(root).some((e) => e.getAttribute("id") === "pro-row-months")).toBe(true);
      S.tab = "staff";
      press(byKey(root, "pro.see")!);
      expect([proPageOpen(), proOpenedFrom()]).toEqual([true, { tab: "staff", fees: null, row: "months" }]);
      closePro();
      expect(S.tab).toBe("staff");
      setSwitch(x.w, false);
      draw(root, null);
      draw(root, h(LockedRow, { k: "months", line: "Older months are in Pro." }));
      expect(root.textContent).toBe("");
    });
  });

  it("the fold: shut it reads nothing, open it shows its part; without Pro the row stands in its place, and with Pro off nothing", async () => {
    await withMiniDom(async (root) => {
      let reads = 0;
      const fold = () => draw(root, h(ProFold, { k: "bids", title: "Your bids", locked: "Your past bids are in Pro.", body: () => (reads++, h("p", null, "Every bid")) }));
      stand(x, "trial");
      fold();
      await settle();
      expect([text(root).trim(), reads]).toEqual(["Your bids Pro", 0]);
      const d = all(root).find((e) => e.localName === "details")!;
      d.open = true;
      press(d, "toggle");
      await settle();
      expect(text(root)).toContain("Every bid");
      expect(reads).toBeGreaterThan(0);
      stand(x, "lapsed");
      draw(root, null);
      fold();
      await settle();
      expect(text(root)).toBe("Your past bids are in Pro.ProSee Pro");
      setSwitch(x.w, false);
      draw(root, null);
      fold();
      expect(root.textContent).toBe("");
    });
  });
});

describe("the words", () => {
  const A = ["the start of Mon Mar 30", "27 days 23 h", "1,250.55", "1,250.55"];
  /** What the folds' lines take (MarketsPro.tsx, BidsPro.tsx, HaulsPro.tsx, PayersPro.tsx, RivalPro.tsx, AheadPro.tsx, LotPro.tsx), at their longest. */
  const FOLDS: Record<string, unknown[]> = {
    reach: ["Wed Mar 30", 89], daysMissing: [1, "Wed Mar 30"], cityHead: ["Dry van", "Dallas–Fort Worth"], lastDays: [90], allDays: [89], todayLoads: [99], wayUp: ["5.25", "4.25", 21], wayDown: ["4.25", "5.25", 21], wayFlat: ["4.25", "4.25", 21],
    lanesNote: [5], roundWon: [12, 30], lane: ["Dallas–Fort Worth", "Salt Lake City"], bidTruck: [112], bidAt: ["dispatcher", "12.34", "12.34"], lostRate: ["Mesa Lantern Freight", "12.34"], lostSame: ["Mesa Lantern Freight"],
    lostRecord: ["Mesa Lantern Freight", "12.34"], lostNearer: ["Mesa Lantern Freight", "12.34"], lostHome: ["Mesa Lantern Freight", "12.34"], lostNoWhy: ["Mesa Lantern Freight", "12.34"], lostBusy: ["Mesa Lantern Freight", "12.34"], lostMine: ["12.34"],
    spanDays: [90], winShare: [12, 130, "9%"], winNone: [90], byLaneMost: [10], band: [90, 95],
    haulNone: [90], haulFrom: ["1,250,550", 1_250], idleOf: ["89.9", 90], idleOfTrucks: ["4,099.9", 4_500], costAll: ["12.34"], bookedNone: [90], figuresOf: ["Pacheco & Sons Trucking LLC"], payersEmpty: [90], paysRate: ["12.34", 1_250], takesDays: ["30.5", 1_250], lateOf: [130, 1_250, "10%"], lostFd: ["1,250,550"],
    openLeft: [1_250], spotLeft: [1_250], soldLeft: [1_250], lostNone: ["Pacheco & Sons Trucking LLC"], lostAll: ["Pacheco & Sons Trucking LLC", 1_250], lostBusyLoads: [1_250], lostMost: [20], lostLoads: [1_250],
    aheadWhat: [90], aheadLaunch: ["Wed Mar 30"], aheadEnd: [90], fdOn: ["−1,250,550", "the night of Wed Mar 30"], aheadNight: ["Wed Mar 30"], aheadUnder: ["Wed Mar 30"], aheadChart: [90, "−1,250,550", "the night of Wed Mar 30"], aheadFd: ["1,250,550", true], aheadFeeBy: ["Pacheco & Sons Trucking LLC"],
    aheadGuess: [28], aheadGuessFrom: ["Wed Mar 30"], aheadGuessGap: ["Wed Mar 30"], aheadGuessCarrier: ["Pacheco & Sons Trucking LLC"], aheadGuessEnd: [28], aheadAbout: ["−1,250,500"], aheadChartGuess: [28, "−1,250,500"], aheadKeyGuess: [28], "aheadGuessRows.over": [28], "aheadGuessRows.week": ["Mar 24", "Mar 30", "worst"],
    nextWhich: ["Used Highway Pro · reefer"], nextFrom: ["Wed Mar 30"], paybackWeeks: [1_250], "weekRows.loan": [104], "weekRows.upkeep": ["12,500"], "weekRows.upkeepOnly": ["12,500"],
    lotBadge: [1_250], lotMatch: [1_250], lotNone: [90], trucks: [1_250], days: ["89.5"], miles: ["1,250,550"], leftOn: ["Wed Mar 30"],
    reportDoor: ["Wed Mar 30"], reportDoorFirst: ["Wed Mar 30", "06:00"], reportFirst: ["Wed Mar 30", "06:00"], reportLost: ["Wed Mar 30", "06:00"], reportSpan: ["Sat Mar 26", "Wed Mar 30", true], reportMissing: [1, "Wed Mar 30"], reportOwed: [true], reportMove: ["1,250,550", false], reportFar: [40],
    reportDown: ["1,250,550", "1,250,550", true], reportHauled: [125, "1,250,550", "1,250,550", "the settlement fee (1,250,550 FD)"], reportBig: ["the settlement fee", "1,250,550"], reportAll: [125], reportOne: ["Oklahoma City → Salt Lake City"], reportBest: ["Oklahoma City → Salt Lake City"], reportWorst: ["Oklahoma City → Salt Lake City"],
    reportFuel: ["12,550"], reportSatMore: [125], reportLostAt: [12, 125], reportLostTo: [[["Pacheco & Sons Trucking LLC", 50], ["Mesa Lantern Freight", 40], ["Kettle Creek Haulers", 20]], 15], reportDue: [7], reportDueNone: [7], reportDueN: ["Carrier pay you owe", 125], reportLaunch: ["Wed Mar 30"], reportMovesCarrier: ["Pacheco & Sons Trucking LLC"],
    reportEmpty: [4_500, "Oklahoma City, OK"], reportParked: [12], reportLot: [125], reportRow: [125, "1,250,550", false], reportKept: [4, "06:00", 90],
  };
  const lines: [string, string][] = Object.entries(PRO).flatMap(([k, v]) =>
    typeof v === "string" ? [[k, v] as [string, string]] : typeof v === "function" ? [[k, FOLDS[k] ? (v as (...a: unknown[]) => string)(...FOLDS[k]!) : k === "week" ? PRO.week(28) : k === "didTruck" ? PRO.didTruck(12) : k === "lockedCash" ? PRO.lockedCash(30) : k === "cashMissing" ? PRO.cashMissing(1, "Wed Mar 30") : k === "askCostCarrier" ? PRO.askCostCarrier("$5.00", "1,250.55", "Mesa Lantern Freight", "120,250.55") : (v as (...a: string[]) => string)(...A)] as [string, string]] : Object.entries(v as Record<string, string | ((...a: unknown[]) => string)>).map(([j, s]) => [`${k}.${j}`, typeof s === "function" ? s(...FOLDS[`${k}.${j}`]!) : s] as [string, string]),
  );
  const parts = PRO_PARTS.flatMap((p) => [p.name, p.what]);

  it("each explains one thing in 140 characters at most", () => {
    for (const [k, s] of lines) expect(s.length, `${k}: ${s}`).toBeLessThanOrEqual(140);
    for (const s of parts) expect(s.length, s).toBeLessThanOrEqual(140);
  });

  it("none suggests Pro wins loads or earns more, and none leans on the player", () => {
    const told = [...lines.map(([, s]) => s), ...parts, ...Object.values(HELP_PRO).map((v) => (typeof v === "function" ? (v as (a: string) => string)("500") : String(v)))];
    for (const s of told) {
      expect(s).not.toMatch(/\b(earn more|win more|beat|edge|advantage|smarter|better|upgrade|unlock|hurry|don't miss|last chance|only today|limited)\b/i);
      expect(s).not.toContain("—");
    }
  });

  it("the list names every planned part once, nine of them ready so far, and no paint, dispatcher tool or date", () => {
    expect(PRO_PARTS.map((p) => p.id)).toEqual(["history", "report", "markets", "bids", "people", "payers", "rivals", "ahead", "lot", "export", "plate"]);
    expect(PRO_PARTS.filter((p) => p.ready).map((p) => p.id)).toEqual(["history", "report", "markets", "bids", "people", "payers", "rivals", "ahead", "lot"]);
    // The history holds the dispatcher's notes, which are words to read; no part offers a tool over the dispatcher.
    for (const s of parts) expect(s.replace(/your dispatcher's (older |latest )?notes/g, "")).not.toMatch(/paint|dispatcher|playbook|alert|soon|later|week of|20\d\d|January|February|March|April|June|July|August|September|October|November|December/i);
  });

  it("a fee week is 28 game days, which the page calls one real week in the live world", () => {
    expect(feeWeekDays(x.w)).toBe(28);
    expect(GAME_CONFIG.token.fees.weekDays).toBe(28);
    expect(PRO.week(28)).toContain("28 game days, or one real week in the live world");
  });

  it("the Fees page keeps its own name", () => expect(FEES.title).toBe("Fees"));
});

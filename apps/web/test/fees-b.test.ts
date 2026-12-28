import "./seed.js";
import { afterEach, describe, expect, it } from "vitest";
import { h } from "preact";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { applyAction, companyAccount, dailyFees, EXCHANGE_ACCOUNT, feeFdFor, feeFileUsd, feePriceUsd, HAUL_POT, haulPotDrawn, launchToken, PERMANENT_BAR, truckCap, type Action, type Company, type World } from "@lanes/engine";
import { FEES } from "../src/copy-fees.js";
import { fdCents, perFd, perMile, SALE, usdCents } from "../src/copy-sale.js";
import { dateLabel, fdFull, pct } from "../src/format.js";
import { joinCompany, newWorld } from "../src/game.js";
import { allowance, cashOutsHeld, filing, mustFile, pot, quote, saleShut } from "../src/saleview.js";
import { S } from "../src/state.js";
import { FdSale, FeeFileLine, FileAuthority, PotLine } from "../src/ui/FdSale.js";
import { closeFees, feesPageOpen } from "../src/ui/FeeNotice.js";
import { all, draw, type MiniEl, press, settle, withMiniDom } from "./minidom.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Selling FD under the fees (part B, ui/FdSale.tsx, saleview.ts): filing authority before the first sale, the allowance and
 * a sale's quote as the player types, cash-outs held while a fee is unpaid, and the haulers' pot. Each state of the fees is
 * drawn with a test world; with the switches off the part draws nothing of its own.
 */

const ON = applyLevers(GAME_RUN, { "token.fees.enabled": true, "token.exchange.allowance.enabled": true, "token.circular.teamToReserve": true, "token.bridge.enabled": true });
const OFF = applyLevers(GAME_RUN, { "token.fees.enabled": false, "token.exchange.allowance.enabled": false, "token.bridge.enabled": true });

type Fake = { kind: "test"; w: World; player: Company; carrier: Company; broken: null; sent: Action[]; act(a: Action): { ok: boolean; reason?: string } };

/** A test world with one company of the player's at LAX, and a stand-in game that records the orders sent and applies them. */
function world(cfg: EconomyConfig, live = false): Fake {
  const w = newWorld(11, cfg, "test");
  const c = joinCompany(w, "test", "Mesa Lantern Freight", "LAX")!;
  if (live) launchToken(w);
  const sent: Action[] = [];
  const g: Fake = {
    kind: "test",
    w,
    player: c,
    carrier: c,
    broken: null,
    sent,
    act(a) {
      sent.push(a);
      return applyAction(w, c.id, a) as { ok: boolean; reason?: string };
    },
  };
  S.game = g as never;
  return g;
}
const grant = (w: World, c: Company, fd: number) => w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), fd, `grant:${c.id}:test`);
const day = (w: World) => Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
const byKey = (root: MiniEl, k: string) => all(root).find((e) => e.getAttribute("data-help") === k);
const mine = (root: MiniEl) => all(root).filter((e) => /\b(sale\w*|potfold)\b/.test(e.getAttribute("class") ?? "") || (e.getAttribute("data-help") ?? "").startsWith("sale."));

const saved = { game: S.game };
afterEach(() => {
  S.game = saved.game;
});

describe("fees off: the part draws nothing", () => {
  it("every reader is null or empty, and the sale block is the plain row and the bridge's lines", async () => {
    const g = world(OFF, true);
    const { w, player: c } = g;
    expect(filing(w, c)).toBeNull();
    expect(allowance(w, c)).toBeNull();
    expect(quote(w, c, 500)).toBeNull();
    expect(pot(w, c)).toBeNull();
    expect(saleShut(w, c)).toBeNull();
    expect(mustFile(w, c)).toBe(false);
    c.withdrawals.push({ fd: 100, day: day(w) });
    expect(cashOutsHeld(w, c)).toBeNull();
    await withMiniDom(async (root) => {
      draw(root, h("div", null, h(FileAuthority, { c }), h(FdSale, { c }), h(PotLine, { c })));
      await settle();
      expect(mine(root)).toEqual([]);
      expect(byKey(root, "money.sellField")).toBeTruthy();
      expect(byKey(root, "money.sellFd")).toBeTruthy();
      expect(root.textContent).toContain("Every withdrawal is a sale");
      expect(root.textContent).not.toContain("authority");
    });
  });

  it("a sale is sent as before, the typed amount", async () => {
    const g = world(OFF, true);
    await withMiniDom(async (root) => {
      draw(root, h(FdSale, { c: g.player }));
      await settle();
      const field = byKey(root, "money.sellField")!;
      (field as unknown as { value: string }).value = "300";
      press(field, "input");
      await settle();
      press(byKey(root, "money.sellFd")!);
      expect(g.sent).toEqual([{ type: "sell_fd", fd: 300 }]);
    });
  });
});

describe("before authority is filed", () => {
  it("the filing box: today's price in dollars and FD, what it changes, and the order it sends after one question", async () => {
    const g = world(ON);
    const { w, player: c } = g;
    grant(w, c, 10_000);
    const f = filing(w, c)!;
    expect(f.carrierFiles).toBe(false);
    expect(f.usd).toBe(feeFileUsd(w, c));
    expect(f.fd).toBe(feeFdFor(w, f.usd));
    expect(f.truckLimit).toBe(ON.token.fees.includedTrucks);
    await withMiniDom(async (root) => {
      draw(root, h(FileAuthority, { c }));
      await settle();
      const t = root.textContent;
      expect(t).toContain(SALE.fileToday(usdCents(f.usd), fdCents(f.fd), perFd(feePriceUsd(w))));
      expect(t).toContain(SALE.changeTrucks(ON.token.fees.includedTrucks, truckCap(w, c, false)));
      // Before the token's launch a loaded mile adds nothing yet, so nothing is said of the allowance.
      expect(t).not.toContain(SALE.changeAllowance);
      expect(t).toContain(SALE.interestNote(ON.token.fees.interestPctMonth, ON.token.fees.monthDays));
      // payIn "fd" (the default): no dollar button.
      expect(byKey(root, "sale.fileUsd")).toBeUndefined();
      press(byKey(root, "sale.file")!);
      await settle();
      expect(g.sent).toEqual([]);
      expect(root.textContent).toContain(SALE.fileAsk(usdCents(f.usd), fdCents(f.fd), f.endsAtLaunch));
      press(byKey(root, "twotap.go")!);
      await settle();
      expect(g.sent).toEqual([{ type: "pay_fee", in: "fd", file: true }]);
      // Filed: the box is gone.
      draw(root, h(FileAuthority, { c }));
      await settle();
      expect(root.textContent).toBe("");
    });
    expect(filing(w, c)).toBeNull();
    expect(mustFile(w, c)).toBe(false);
  });

  it("before the token's launch: filing lifts the truck limit and opens no selling, and one paid in FD is asked for again", async () => {
    const g = world(applyLevers(ON, { "token.fees.launchEndsBetaPaid": true }));
    const { w, player: c } = g;
    grant(w, c, 10_000);
    const f = filing(w, c)!;
    expect(f).toMatchObject({ live: false, endsAtLaunch: true, truckCap: truckCap(w, c, false) });
    await withMiniDom(async (root) => {
      draw(root, h(FeeFileLine, { c }));
      await settle();
      const line = SALE.fileLineEarly(usdCents(f.usd), fdCents(f.fd), f.truckLimit, true);
      expect(line).toContain("Selling opens when the token launches, and if you pay in FD, you'll need to file again then");
      expect(root.textContent).toContain(line);
      draw(root, h(FileAuthority, { c }));
      await settle();
      expect(root.textContent).toContain(SALE.untilThen(f.truckLimit, false));
      press(byKey(root, "sale.file")!);
      await settle();
      const ask = SALE.fileAsk(usdCents(f.usd), fdCents(f.fd), true);
      expect(ask).toContain("It lasts until the token launches, and then you'll need to file again.");
      expect(root.textContent).toContain(ask);
    });
    expect(SALE.fileDone(3, false)).not.toContain("Selling");
    expect(SALE.fileDone(3, true)).toContain("Selling is open");
    expect(applyAction(w, c.id, { type: "pay_fee", in: "fd", file: true })).toMatchObject({ ok: true });
    // Filed, the engine still sells nothing, and its launch asks for the filing again.
    expect(applyAction(w, c.id, { type: "sell_fd", fd: 200 }).ok).toBe(false);
    launchToken(w);
    expect(mustFile(w, c)).toBe(true);
  });

  it("interest since the first day, and a bill due now, are rows of their own", async () => {
    const g = world(ON);
    const { w, player: c } = g;
    grant(w, c, 10_000);
    const r = (w.fees ??= { co: {}, potLockedFd: 0, revenueUsd: 0 });
    // The account opens at the day's end; then its interest's start moves back two real months and a week falls due.
    dailyFees(w, day(w));
    const acct = r.co[c.id]!;
    acct.authFrom = day(w) - 2 * ON.token.fees.monthDays;
    acct.dueUsd = ON.token.fees.weekUsd;
    const f = filing(w, c)!;
    expect(f.interestUsd).toBeGreaterThan(0);
    expect(f.dueUsd).toBeCloseTo(ON.token.fees.weekUsd, 2);
    await withMiniDom(async (root) => {
      draw(root, h(FileAuthority, { c }));
      await settle();
      expect(root.textContent).toContain(usdCents(f.interestUsd));
      expect(root.textContent).toContain(SALE.rowDue);
    });
  });

  it("short of FD, the button is shut and says why", async () => {
    const g = world(ON);
    const { w, player: c } = g;
    const cash = w.ledger.balance(companyAccount(c.id));
    w.ledger.post(w.t, companyAccount(c.id), "sink:fuel", Math.max(0, cash - 1), "test:spend");
    const f = filing(w, c)!;
    await withMiniDom(async (root) => {
      draw(root, h(FileAuthority, { c }));
      await settle();
      const b = byKey(root, "sale.file")!;
      expect(b.hasAttribute("disabled") || b.getAttribute("aria-disabled") === "true").toBe(true);
      expect(b.getAttribute("data-help-shut")).toBe(SALE.fileShortFd(fdCents(f.fd), fdCents(f.cashFd)));
    });
  });

  it("with dollars allowed too (payIn either), a button for each", async () => {
    const g = world(applyLevers(ON, { "token.fees.payIn": "either" }));
    await withMiniDom(async (root) => {
      draw(root, h(FileAuthority, { c: g.player }));
      await settle();
      expect(byKey(root, "sale.file")).toBeTruthy();
      expect(byKey(root, "sale.fileUsd")).toBeTruthy();
      press(byKey(root, "sale.fileUsd")!);
      await settle();
      press(byKey(root, "twotap.go")!);
      expect(g.sent).toEqual([{ type: "pay_fee", in: "usd", file: true }]);
    });
  });

  it("a sale pressed before filing sends nothing and opens the Fees page at the filing box; Money keeps one line and a door; the allowance earned waits for it", async () => {
    const g = world(ON, true);
    const { w, player: c } = g;
    grant(w, c, 5_000);
    (w.allowance ??= { odo: {}, cleared: {}, period: { start: -1, miles: 0, rate: 0 }, totals: { grantedFd: 0, usedFd: 0, penaltyFd: 0, paidFd: 0 } }).held = { [c.id]: 340 };
    expect(allowance(w, c)!.heldFd).toBe(340);
    const f = filing(w, c)!;
    await withMiniDom(async (root) => {
      S.tab = "money";
      draw(root, h(FdSale, { c }));
      await settle();
      expect(root.textContent).toContain(SALE.heldRow);
      // The filing box is the Fees page's: Money says what it costs today and opens it.
      expect(byKey(root, "sale.file")).toBeUndefined();
      expect(root.textContent).toContain(SALE.fileLine(usdCents(f.usd), fdCents(f.fd), ON.token.fees.includedTrucks));
      press(byKey(root, "sale.fileDoor")!);
      expect(feesPageOpen()).toBe(true);
      closeFees();
      const b = byKey(root, "sale.sellUnfiled")!;
      press(b);
      await settle();
      expect(g.sent).toEqual([]);
      expect(feesPageOpen()).toBe(true);
      closeFees();
      // In the filing box, the allowance earned meanwhile is named.
      draw(root, h(FileAuthority, { c }));
      await settle();
      expect(root.textContent).toContain(SALE.changeHeld(fdFull(340)));
    });
    // The engine refuses the same sale in its own words.
    expect(applyAction(w, c.id, { type: "sell_fd", fd: 200 })).toMatchObject({ ok: false, reason: expect.stringContaining("file your authority first") });
  });

  it("cash-outs asked before filing are held, and the block says so where they wait", async () => {
    const g = world(ON, true);
    const { w, player: c } = g;
    c.withdrawals.push({ fd: 150, day: day(w) });
    expect(cashOutsHeld(w, c)).toBe("file");
    await withMiniDom(async (root) => {
      draw(root, h(FdSale, { c }));
      await settle();
      expect(root.textContent).toContain(SALE.heldFile);
    });
  });
});

describe("the token's launch and a filing", () => {
  it("before it, the box says a filing paid in FD ends then; after it, the sale screen asks again and says why", async () => {
    const g = world(ON);
    const { w, player: c } = g;
    grant(w, c, 20_000);
    expect(filing(w, c)).toMatchObject({ endsAtLaunch: true, endedDay: null });
    await withMiniDom(async (root) => {
      draw(root, h(FileAuthority, { c }));
      await settle();
      expect(root.textContent).toContain(SALE.fileEnds(w.cfg.token.betaYears));
      expect(g.act({ type: "pay_fee", in: "fd", file: true })).toEqual({ ok: true });
      expect(mustFile(w, c)).toBe(false);
      w.t += 3 * w.cfg.time.gameMinutesPerDay;
      launchToken(w);
      grant(w, c, 20_000);
      w.token.poolUsd = w.ledger.balance(EXCHANGE_ACCOUNT) * 0.01;
      const f = filing(w, c)!;
      expect(f).toMatchObject({ endsAtLaunch: false, endedDay: w.token.launchDay });
      expect(mustFile(w, c)).toBe(true);
      draw(root, h("div", null, h(FdSale, { c }), h(FileAuthority, { c })));
      await settle();
      expect(root.textContent).toContain(SALE.fileLineAgain(usdCents(f.usd), fdCents(f.fd), f.truckLimit));
      expect(root.textContent).toContain(SALE.fileAgain(dateLabel(w.token.launchDay!)));
      expect(root.textContent).not.toContain(SALE.fileEnds(w.cfg.token.betaYears));
      expect(byKey(root, "sale.sellUnfiled")).toBeTruthy();
    });
  });

  it("a company that hadn't filed, and one filed in dollars, are told nothing of the kind", () => {
    const g = world(applyLevers(ON, { "token.fees.payIn": "either" }));
    const { w, player: c } = g;
    c.usd.wallet = 500;
    const d = joinCompany(w, "test", "Alder Creek Freight", "LAX")!;
    d.human = true;
    dailyFees(w, day(w));
    expect(g.act({ type: "pay_fee", in: "usd", file: true })).toEqual({ ok: true });
    w.t += 3 * w.cfg.time.gameMinutesPerDay;
    launchToken(w);
    expect(filing(w, c), "paid in dollars, it stays filed").toBeNull();
    expect(filing(w, d)?.endedDay).toBeNull();
  });
});

/** The token has launched, the company files its authority after it and holds free FD to sell; its allowance is set to `allow`. */
function filed(allow: number): Fake {
  const g = world(ON);
  const { w, player: c } = g;
  launchToken(w);
  grant(w, c, 40_000);
  // Dollars on the pool's buying side at a cent an FD, so a fee has its price and a sale finds a buyer.
  w.token.poolUsd = w.ledger.balance(EXCHANGE_ACCOUNT) * 0.01;
  expect(applyAction(w, c.id, { type: "pay_fee", in: "fd", file: true })).toEqual({ ok: true });
  (w.allowance ??= { odo: {}, cleared: {}, period: { start: -1, miles: 0, rate: 0 }, totals: { grantedFd: 0, usedFd: 0, penaltyFd: 0, paidFd: 0 } }).cleared[c.id] = allow;
  g.sent.length = 0;
  return g;
}

describe("paid up: the allowance and a sale's quote", () => {
  it("inside the allowance: the normal fee, the fee in FD and what lands", async () => {
    const g = filed(800);
    const { w, player: c } = g;
    const q = quote(w, c, 500)!;
    expect(q.beyondFd).toBe(0);
    expect(q.normalRate).toBeLessThan(ON.token.exchange.allowance.penaltyPct);
    await withMiniDom(async (root) => {
      draw(root, h(FdSale, { c }));
      await settle();
      const field = byKey(root, "sale.field")!;
      (field as unknown as { value: string }).value = "500";
      press(field, "input");
      await settle();
      const t = root.textContent;
      expect(t).toContain(SALE.allowValue(fdFull(800)));
      expect(t).toContain(SALE.quoteInside(fdFull(500), pct(q.normalRate!)));
      expect(t).toContain(SALE.quoteFee(fdFull(q.feeFd), pct(q.rate)));
      expect(q.usd).toBeGreaterThan(0);
      expect(t).toContain(SALE.quoteLands(fdFull(q.netFd), usdCents(q.landsUsd)));
      expect(byKey(root, "sale.fit")).toBeUndefined();
      press(byKey(root, "money.sellFd")!);
      expect(g.sent).toEqual([{ type: "sell_fd", fd: 500 }]);
    });
  });

  it("beyond the allowance: the split, the high fee, and a press that fits the sale to the allowance", async () => {
    const g = filed(400);
    const { w, player: c } = g;
    const q = quote(w, c, 1_000)!;
    expect(q.insideFd).toBe(400);
    expect(q.beyondFd).toBe(600);
    expect(q.highRate).toBeCloseTo(ON.token.exchange.allowance.penaltyPct, 6);
    // The blend the engine quotes is the two parts' fees over the whole.
    expect(q.rate * 1_000).toBeCloseTo(400 * q.normalRate! + 600 * q.highRate, 6);
    await withMiniDom(async (root) => {
      draw(root, h(FdSale, { c }));
      await settle();
      const field = byKey(root, "sale.field")!;
      (field as unknown as { value: string }).value = "1000";
      press(field, "input");
      await settle();
      expect(root.textContent).toContain(SALE.quoteSplit(fdFull(400), pct(q.normalRate!), fdFull(600), pct(q.highRate)));
      expect(root.textContent).toContain(SALE.quotePot);
      press(byKey(root, "sale.fit")!);
      await settle();
      const f2 = byKey(root, "sale.field")!;
      expect((f2 as unknown as { value?: string }).value ?? f2.getAttribute("value")).toBe("400");
      press(byKey(root, "money.sellFd")!);
      expect(g.sent).toEqual([{ type: "sell_fd", fd: 400 }]);
    });
  });

  it("an empty allowance: every FD pays the high fee; with no dollars on the buying side, it says a sale finds no buyer", async () => {
    const g = filed(0);
    const { w, player: c } = g;
    const q = quote(w, c, 300)!;
    expect(q.insideFd).toBe(0);
    expect(q.rate).toBeCloseTo(ON.token.exchange.allowance.penaltyPct, 6);
    w.token.poolUsd = 0;
    await withMiniDom(async (root) => {
      draw(root, h(FdSale, { c }));
      await settle();
      const field = byKey(root, "sale.field")!;
      (field as unknown as { value: string }).value = "300";
      press(field, "input");
      await settle();
      expect(root.textContent).toContain(SALE.quoteBeyond(fdFull(300), pct(quote(w, c, 300)!.highRate)));
      expect(root.textContent).toContain(SALE.quoteNoBid);
    });
  });

  it("how it's earned: the rate a loaded mile adds now and the ramp", async () => {
    const g = filed(100);
    const { w, player: c } = g;
    w.allowance!.odo[c.id] = ON.token.exchange.allowance.rampMiles / 4;
    const a = allowance(w, c)!;
    expect(a.perMileNow).toBeCloseTo(a.perMileFull / 4, 9);
    await withMiniDom(async (root) => {
      draw(root, h(FdSale, { c }));
      await settle();
      expect(root.textContent).toContain(SALE.howNow(perMile(a.perMileNow), perMile(a.perMileFull), fdFull(a.rampMiles), pct(0.25)));
    });
  });

  it("coming due and due soon change nothing in the sale, and a bill the cash covers never shuts it", () => {
    const g = filed(500);
    const { w, player: c } = g;
    const r = w.fees!.co[c.id]!;
    r.next = day(w) + 1;
    expect(saleShut(w, c)).toBeNull();
    expect(quote(w, c, 100)).not.toBeNull();
    const before = w.ledger.balance(companyAccount(c.id));
    w.t += w.cfg.time.gameMinutesPerDay;
    dailyFees(w, day(w) - 1);
    expect(r.next).toBeGreaterThan(day(w));
    expect(w.ledger.balance(companyAccount(c.id))).toBeLessThan(before);
    expect(saleShut(w, c)).toBeNull();
  });
});

describe("stopped and closed", () => {
  it("stopped: the sale is shut and says why; cash-outs waiting are held", async () => {
    const g = filed(500);
    const { w, player: c } = g;
    w.fees!.co[c.id]!.dueUsd = ON.token.fees.weekUsd;
    w.fees!.co[c.id]!.unpaid = 1;
    c.withdrawals.push({ fd: 200, day: day(w) });
    expect(saleShut(w, c)).toBe("stopped");
    expect(cashOutsHeld(w, c)).toBe("stopped");
    await withMiniDom(async (root) => {
      draw(root, h(FdSale, { c }));
      await settle();
      const b = byKey(root, "money.sellFd")!;
      expect(b.hasAttribute("disabled") || b.getAttribute("aria-disabled") === "true").toBe(true);
      expect(b.getAttribute("data-help-shut")).toBe(SALE.shutStopped);
      expect(root.textContent).toContain(SALE.heldStopped);
    });
    expect(applyAction(w, c.id, { type: "sell_fd", fd: 100 })).toMatchObject({ ok: false, reason: "a fee is due: pay it first" });
  });

  it("stopped and not filed: paying alone doesn't open selling, and it says so", async () => {
    const g = world(ON, true);
    const { w, player: c } = g;
    grant(w, c, 5_000);
    dailyFees(w, day(w));
    w.fees!.co[c.id]!.dueUsd = ON.token.fees.weekUsd;
    w.fees!.co[c.id]!.unpaid = 1;
    expect(mustFile(w, c)).toBe(true);
    await withMiniDom(async (root) => {
      draw(root, h(FdSale, { c }));
      await settle();
      expect(root.textContent).toContain(SALE.shutStoppedUnfiled);
      expect(root.textContent).not.toContain(SALE.shutStopped);
    });
  });

  it("wound up with its authority barred for good: paying the fee opens a filed company's sale again", async () => {
    const g = filed(500);
    const { w, player: c } = g;
    w.fees!.co[c.id]!.dueUsd = ON.token.fees.weekUsd;
    c.liquidatingSince = day(w);
    c.authority.status = "revoked";
    c.authority.barredUntil = PERMANENT_BAR;
    expect(saleShut(w, c)).toBe("barred");
    await withMiniDom(async (root) => {
      draw(root, h(FdSale, { c }));
      await settle();
      expect(byKey(root, "money.sellFd")!.getAttribute("data-help-shut")).toBe(SALE.shutWindUpFiled);
    });
  });

  it("being wound up for its debts with a bill due: only the fee holds a filed company's sale", async () => {
    const g = filed(500);
    const { w, player: c } = g;
    w.fees!.co[c.id]!.dueUsd = ON.token.fees.weekUsd;
    c.liquidatingSince = day(w);
    expect(saleShut(w, c)).toBe("windUp");
    await withMiniDom(async (root) => {
      draw(root, h(FdSale, { c }));
      await settle();
      expect(byKey(root, "money.sellFd")!.getAttribute("data-help-shut")).toBe(SALE.shutWindUpFiled);
    });
  });

  it("closed for unpaid fees: no filing box, the sale shut with the comeback named", async () => {
    const g = filed(500);
    const { w, player: c } = g;
    w.fees!.co[c.id]!.closed = true;
    expect(saleShut(w, c)).toBe("closed");
    expect(filing(w, c)).toBeNull();
    await withMiniDom(async (root) => {
      draw(root, h(FdSale, { c }));
      await settle();
      expect(byKey(root, "money.sellFd")!.getAttribute("data-help-shut")).toBe(SALE.shutClosed);
      expect(root.textContent).not.toContain(SALE.fileTitle);
    });
  });
});

describe("the haulers' pot", () => {
  it("its balance, this period's rate and what the company drew, as the engine keeps it (haulPotDrawn)", async () => {
    const g = filed(0);
    const { w, player: c } = g;
    w.ledger.post(w.t, "faucet:starting_grant", HAUL_POT, 900, "test:pot");
    w.allowance!.period = { start: day(w), miles: 0, rate: 0.05 };
    // What noteDelivery keeps for each payout: in all, this period, and the period's start.
    w.ledger.post(w.t, HAUL_POT, companyAccount(c.id), 20, `haul:${c.id}:1`);
    w.allowance!.drawn = { [c.id]: [20, 20, day(w)] };
    expect(haulPotDrawn(w, c)).toEqual({ totalFd: 20, periodFd: 20, periodStart: day(w) });
    const p = pot(w, c)!;
    expect(p.ratePerMile).toBe(0.05);
    expect(p.drewPeriodFd).toBe(20);
    expect(p.drewAllFd).toBe(20);
    expect(p.fd).toBe(880);
    expect(p.nextRateDay).toBe(day(w) + ON.token.exchange.allowance.payEveryDays);
    // A new period: this period's draw starts again, the total stays.
    w.allowance!.period = { start: day(w) + 7, miles: 0, rate: 0.04 };
    expect(pot(w, c)!.drewPeriodFd).toBe(0);
    w.ledger.post(w.t, HAUL_POT, companyAccount(c.id), 4, `haul:${c.id}:3`);
    w.allowance!.drawn = { [c.id]: [24, 4, day(w) + 7] };
    expect(pot(w, c)!.drewPeriodFd).toBe(4);
    expect(pot(w, c)!.drewAllFd).toBe(24);
    await withMiniDom(async (root) => {
      draw(root, h(PotLine, { c }));
      await settle();
      expect(root.textContent).toContain(SALE.potRate(perMile(0.04)));
      expect(root.textContent).toContain(SALE.potDrewShort(fdFull(4)));
      expect(root.textContent).not.toContain(SALE.potOff);
    });
  });

  it("before the first rate, and while a fee is unpaid", async () => {
    const g = filed(0);
    const { w, player: c } = g;
    w.fees!.co[c.id]!.dueUsd = ON.token.fees.weekUsd;
    const p = pot(w, c)!;
    expect(p.paidUp).toBe(false);
    await withMiniDom(async (root) => {
      draw(root, h(PotLine, { c }));
      await settle();
      expect(root.textContent).toContain(SALE.potNoRate);
      expect(root.textContent).toContain(SALE.potOff);
    });
  });
});

describe("Julia's words for this part", () => {
  it("say what the code does, in the voice's limits", () => {
    const sample = (v: unknown): string[] => (typeof v === "string" ? [v] : typeof v === "function" ? [(v as (...a: string[]) => string)("12", "34", "56", "78")] : []);
    const lines = Object.values(SALE).flatMap(sample);
    expect(lines.length).toBeGreaterThan(40);
    for (const l of lines) {
      expect(l, l).not.toMatch(/\b(trial|experiment|swarm|exploit|farm\w*|punish\w*|penalt\w*)\b/i);
      expect(l, l).not.toMatch(/\s{2}|\s$|^\s/);
    }
  });
});

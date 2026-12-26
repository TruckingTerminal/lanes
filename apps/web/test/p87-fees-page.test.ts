import "./seed.js";
import { readFileSync } from "node:fs";
import { h } from "preact";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { companyAccount, feeMoneyFrom, feeOrderRefusal, stakeAccount, type Action, type Company, type World } from "@lanes/engine";
import { FEES } from "../src/copy-fees.js";
import { perFd } from "../src/copy-sale.js";
import { backPay, backWait, brokerageAt, fdc, fdPay, feeShutWords, feeView, feeWordsGone, moneySources, usdc } from "../src/feeview.js";
import { S } from "../src/state.js";
import { tabLocked } from "../src/tutorial.js";
import { Btn } from "../src/ui/bits.js";
import { Switch } from "../src/ui/fields.js";
import { askBack, closeFees, closeFeeSheet, closedLine, FeeShutLine, openFees } from "../src/ui/FeeNotice.js";
import { FeesPage } from "../src/ui/panels/Fees.js";
import { at, feesConfig, feesWorld, type FeesWorld } from "./fees-a-world.js";
import { all, draw, type MiniEl, press, settle, withMiniDom } from "./minidom.js";

/**
 * The fee screens as the fees' engine now runs them (page batch P87): the way back paid as pay_fee takes it, the money a
 * stop leaves open read from feeMoneyFrom, a brokerage stopped and wound up with its carrier, the presses the engine
 * refuses shut beforehand with the fee's words, the way back's wait once the trucks are sold, and a refusal's line gone
 * once the fee is paid.
 */

let x: FeesWorld;
beforeAll(() => {
  const cfg = feesConfig(true);
  x = feesWorld({ ...cfg, brokerage: { ...cfg.brokerage, enabled: true } } as typeof cfg, 8_701, 24);
}, 300_000);
afterEach(() => {
  closeFeeSheet();
  closeFees();
  at(x, "calm");
  S.game = x.g as never;
  S.tab = "fleet";
});

const byKey = (root: MiniEl, key: string): MiniEl[] => all(root).filter((e) => e.getAttribute("data-help") === key);
const cash = (w: World, c: Company) => w.ledger.balance(companyAccount(c.id));
/** Sets the company's cash to `fd`, from the faucet or into a sink. */
function cashTo(w: World, c: Company, fd: number): void {
  const now = cash(w, c);
  if (fd > now) w.ledger.post(w.t, "faucet:test", companyAccount(c.id), fd - now, "test:cash");
  else if (fd < now) w.ledger.post(w.t, companyAccount(c.id), "sink:test", now - fd, "test:cash");
}

describe("the way back, paid as the engine takes it", () => {
  it("from the company's FD where it covers the price; the wallet is untouched", () => {
    at(x, "closed");
    const v = feeView(x.w, x.c)!;
    cashTo(x.w, x.c, v.comeback!.fd + 50);
    const p = backPay(x.w, feeView(x.w, x.c)!, "fd")!;
    expect(p).toMatchObject({ fromFd: v.comeback!.fd, fromUsd: 0, why: null });
    const wallet = x.c.usd.wallet;
    const before = cash(x.w, x.c);
    expect(x.g.act({ type: "pay_fee", in: "fd" })).toMatchObject({ ok: true });
    expect(x.c.usd.wallet).toBe(wallet);
    expect(before - cash(x.w, x.c)).toBeCloseTo(p.fromFd, 2);
  });

  it("the FD it doesn't hold is paid from the wallet at the day's price, to the cent the engine takes", () => {
    at(x, "closed");
    cashTo(x.w, x.c, 120.37);
    const v = feeView(x.w, x.c)!;
    const p = backPay(x.w, v, "fd")!;
    expect(p.fromFd).toBe(120.37);
    expect(p.fromUsd).toBeGreaterThan(0);
    expect(p.why).toBeNull();
    const wallet = x.c.usd.wallet;
    expect(x.g.act({ type: "pay_fee", in: "fd" })).toMatchObject({ ok: true });
    expect(wallet - x.c.usd.wallet).toBeCloseTo(p.fromUsd, 2);
    expect(cash(x.w, x.c)).toBeCloseTo(0, 2);
  });

  it("short of both, its press is shut with what it has, and the engine refuses it too", () => {
    at(x, "closed");
    cashTo(x.w, x.c, 0);
    const wallet = x.c.usd.wallet;
    x.c.usd.wallet = 0.5;
    try {
      const p = backPay(x.w, feeView(x.w, x.c)!, "fd")!;
      expect(p.why).toBe(FEES.shortBoth(usdc(p.usd), fdPay(p.fd), "0", usdc(0.5)));
      expect(x.g.act({ type: "pay_fee", in: "fd" }).ok).toBe(false);
    } finally {
      x.c.usd.wallet = wallet;
    }
  });

  it("Come back opens one ask that names the whole price and how it is paid; the line isn't said twice", async () => {
    at(x, "closed");
    cashTo(x.w, x.c, 0);
    const v = feeView(x.w, x.c)!;
    const p = backPay(x.w, v, "fd")!;
    await withMiniDom(async (root) => {
      S.tab = "money";
      openFees();
      askBack();
      draw(root, h(FeesPage, null));
      await settle();
      const how = FEES.backFromWallet(usdc(p.fromUsd));
      expect(root.textContent).toContain(FEES.backAsk(x.c.name, usdc(v.comeback!.usd), how, FEES.backAskOwes([])));
      expect(root.textContent.split(how).length - 1).toBe(1);
      // Paid from the wallet alone: no FD price and no FD total beside it.
      expect(root.textContent).toContain(`${FEES.backTotal}${usdc(v.comeback!.usd)}`);
      expect(root.textContent).not.toMatch(/an FD\b|· [\d,.]+ FD/);
    });
  });
});

describe("the way back's wait", () => {
  it("names the day, and says the trucks are already sold when nothing is left to sell", () => {
    at(x, "winding");
    const v = feeView(x.w, x.c)!;
    const wait = backWait(x.w, v)!;
    expect(wait.kind).toBe("date");
    if (wait.kind !== "date") return;
    const line = closedLine(v);
    expect(line).toContain(usdc(v.comeback!.usd));
    expect(line.includes("once its trucks are sold")).toBe(wait.trucks);
  });
});

describe("the money a stop leaves open", () => {
  it("reads feeMoneyFrom, the stake as the engine would take it back", () => {
    at(x, "stopped");
    cashTo(x.w, x.c, 5_000);
    x.w.ledger.post(x.w.t, companyAccount(x.c.id), stakeAccount(x.c.id), 2_000, "test:stake");
    x.c.stakedFd = 2_000;
    try {
      const m = feeMoneyFrom(x.w, x.c)!;
      const row = moneySources(x.w, x.c).find((s) => s.key === "stake");
      expect(row).toMatchObject({ fd: m.stake.fd, nowFd: m.stake.nowFd, day: m.stake.day });
      expect(m.stake.fd).toBe(2_000);
    } finally {
      x.w.ledger.post(x.w.t, stakeAccount(x.c.id), companyAccount(x.c.id), 2_000, "test:stake");
      x.c.stakedFd = 0;
    }
  });

  it("is empty while the company runs and no bill is close", () => {
    expect(moneySources(x.w, x.c)).toEqual([]);
  });
});

describe("presses the engine refuses are shut beforehand", () => {
  it("a Btn giving an order the stop refuses is aria-disabled with the fee's words, and its press does nothing", async () => {
    at(x, "stopped");
    let pressed = 0;
    await withMiniDom(async (root) => {
      draw(root, h("div", null, h(Btn, { act: "book_load", help: "next.book", onClick: () => pressed++ }, "Book"), h(Btn, { act: "reserve_withdraw", help: "fees.see", onClick: () => pressed++ }, "Withdraw")));
      await settle();
      const [book, withdraw] = all(root).filter((e) => e.tagName === "BUTTON");
      expect(book!.getAttribute("aria-disabled")).toBe("true");
      expect(book!.getAttribute("data-help-shut")).toBe(FEES.refused);
      expect(book!.hasAttribute("disabled")).toBe(false);
      press(book!);
      expect(pressed).toBe(0);
      // Bringing money in stays open while stopped.
      expect(withdraw!.getAttribute("aria-disabled")).toBeNull();
      press(withdraw!);
      expect(pressed).toBe(1);
    });
  });

  it("follows the engine for every kind the stop allows or refuses, and closed shuts settings too", () => {
    at(x, "stopped");
    for (const type of ["book_load", "place_bid", "hire_crew", "buy_asset", "set_compliance", "cash_invoice", "unstake_fd"] as Action["type"][]) {
      const engine = feeOrderRefusal(x.w, x.c, { type } as Action);
      expect(feeShutWords(x.w, x.c, type) === null, type).toBe(engine === null);
    }
    at(x, "closed");
    expect(feeShutWords(x.w, x.c, "set_compliance")).toBe(FEES.refusedClosed);
    expect(feeShutWords(x.w, x.c, "pay_fee")).toBeNull();
  });

  it("a switch whose flip the stop refuses stays put, shut with the words", async () => {
    at(x, "closed");
    let flips = 0;
    await withMiniDom(async (root) => {
      draw(root, h(Switch, { on: false, name: "Night stop", act: "set_night_stop", onFlip: () => flips++ }));
      await settle();
      const sw = all(root).find((e) => e.getAttribute("role") === "switch")!;
      expect(sw.getAttribute("aria-disabled")).toBe("true");
      expect(sw.getAttribute("data-help-shut")).toBe(FEES.refusedClosed);
      press(sw, "change");
      expect(flips).toBe(0);
    });
  });

  it("each screen's head says so once, with its door to the Fees page; nothing while running", async () => {
    await withMiniDom(async (root) => {
      draw(root, h(FeeShutLine, null));
      await settle();
      expect(root.textContent).toBe("");
      at(x, "stopped");
      draw(root, h(FeeShutLine, null));
      await settle();
      expect(root.textContent).toContain(FEES.shutStopped);
      expect(byKey(root, "fees.see").length).toBe(1);
      at(x, "closed");
      draw(root, h(FeeShutLine, null));
      await settle();
      expect(root.textContent).toContain(FEES.shutClosed);
    });
  });

  it("a fee refusal's line goes once the fee is paid; any other refusal stays", () => {
    at(x, "stopped");
    expect(feeWordsGone(x.w, x.c, FEES.refused)).toBe(false);
    at(x, "calm");
    expect(feeWordsGone(x.w, x.c, FEES.refused)).toBe(true);
    expect(feeWordsGone(x.w, x.c, "That load is gone.")).toBe(false);
  });

  it("Money, where the Fees page is, opens to a stopped company before its first load", () => {
    at(x, "stopped");
    expect(tabLocked(x.w, x.c, "money")).toBe(false);
  });
});

describe("the owner's brokerage", () => {
  it("stops with its carrier and is wound up with it; the brokerage's screens say which", async () => {
    if (x.w.ladder) x.w.ladder.brokerage = Math.floor(x.w.t / x.w.cfg.time.gameMinutesPerDay);
    x.w.ledger.post(x.w.t, "faucet:test", companyAccount(x.c.id), 120_000, "test");
    const capital = x.w.cfg.token.staking.roles.broker + x.w.cfg.permits.brokerLicenseRenewalFd + 5_000;
    expect(x.g.act({ type: "form_brokerage", name: "Mesa Lantern Logistics", capitalFd: capital }, "carrier")).toEqual({ ok: true });
    const b = x.g.brokerage!;
    at(x, "stopped");
    expect(brokerageAt(x.w, x.c)).toMatchObject({ name: b.name, woundUp: false });
    await withMiniDom(async (root) => {
      draw(root, h(FeeShutLine, { broker: true }));
      await settle();
      expect(root.textContent).toContain(FEES.brokerStopped(b.name, brokerageAt(x.w, x.c)!.hold, brokerageAt(x.w, x.c)!.hasCash));
      at(x, "winding");
      x.w.fees!.co[x.c.id]!.bro = b.id;
      draw(root, h(FeeShutLine, { broker: true }));
      await settle();
      const at2 = brokerageAt(x.w, x.c)!;
      expect(at2.woundUp).toBe(true);
      expect(root.textContent).toContain(FEES.brokerClosed(b.name, at2.cashFd >= 0.5 ? fdc(at2.cashFd) : null, at2.openLoads, x.w.cfg.token.staking.enabled === true));
    });
  });
});

describe("the load sheet's rail", () => {
  it("clips its knob's row inside the bid card, so the sheet can't scroll sideways", () => {
    const page = readFileSync(new URL("../src/page.html", import.meta.url), "utf8");
    expect(page).toContain(".bidinst { overflow-x: clip; }");
  });
});

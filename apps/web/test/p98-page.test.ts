import "./seed.js";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { h } from "preact";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { allowanceRate, bidAuction, companyAccount, dayOf, feeWeekBill, launchTaxRate, launchToken, payFee, quoteSale, seasonAirdrop, sellableFd, setFeeFromCash, type GameEvent } from "@lanes/engine";
import { FEES, PAID_HOW } from "../src/copy-fees.js";
import { feeView, usdc } from "../src/feeview.js";
import { GAME_CONFIG } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { HELP_MAX, helpLine } from "../src/helplines.js";
import { isLaunch, launchLine } from "../src/launchline.js";
import { LessonLayer } from "../src/school/LessonCard.js";
import { leaveLesson, startLesson } from "../src/school/run.js";
import { S } from "../src/state.js";
import { closeFees, closeFeeSheet, FeeNotice, FeeSheet, openFees, openFeeSheet } from "../src/ui/FeeNotice.js";
import { FeesPage } from "../src/ui/panels/Fees.js";
import { at, feesConfig, feesWorld, type FeesWorld } from "./fees-a-world.js";
import { GAME_RUN } from "./gamerun.js";
import { byKey } from "./helpguard.js";
import { all, draw, MiniEl, press, settle, withMiniDom } from "./minidom.js";

/**
 * Page batch P98: the bill switch's row carries its help key, a lesson's card stands over the fee sheet as over an
 * explanation, the launch's line in the feed, the lines on a bill with the owner's switch off, and the Guide's lines on the
 * token's launch, each held to the engine, the config or the screen, on the page's config and in a world of the game's
 * companies.
 */
const BOTH: [string, EconomyConfig][] = [["the page's config", GAME_CONFIG], ["a world of the game's companies", GAME_RUN]];
const pct = (x: number): string => `${Math.round(x * 100)}%`;
const n = (x: number): string => Math.round(x).toLocaleString("en-US");
const plain = (html: string): string => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/ ([.,;:)])/g, "$1");
const guide = (cfg: EconomyConfig, id: string): string => plain(guidePages(cfg).find((p) => p.id === id)!.html);
const cls = (e: MiniEl): string[] => (e.getAttribute("class") ?? "").split(" ");

afterEach(() => {
  leaveLesson();
  closeFeeSheet();
  closeFees();
  S.explain = null;
});

/** A company in a world of `cfg`, some Miles hauled, the token not launched yet. */
function beta(cfg: EconomyConfig, seed = 9_801): FeesWorld {
  const x = feesWorld(cfg, seed);
  if (!(x.c as FeesWorld["c"] | null)) {
    // Not every hub is open at the start of a world of people's companies: Dallas is.
    x.c = x.g.join("Mesa Lantern Freight", "oo", "DAL")!;
    for (let i = 0; i < 24; i++) x.g.stepHour();
  }
  x.c.milesTotal = 40_000;
  return x;
}

describe("the bill switch on the Fees page", () => {
  it("on and off, its row carries the key with the label in it, the box keeps its own, and a press on the box flips it once", async () => {
    const x = feesWorld(feesConfig(true), 9_802);
    at(x, "calm");
    for (const off of [false, true]) {
      expect(setFeeFromCash(x.w, x.c, !off)).toBe(null);
      const key = off ? "fees.cashOn" : "fees.cashOff";
      await withMiniDom(async (root) => {
        S.tab = "money";
        openFees();
        draw(root, h(FeesPage, null));
        await settle();
        // The first control with the key is the one a lesson rings (LessonCard.tsx findTarget).
        const row = byKey(root, key);
        expect(cls(row)).toContain("row");
        expect(row.textContent).toBe(FEES.cashSwitch);
        const boxes = all(root).filter((e) => e.localName === "input" && e.getAttribute("role") === "switch" && row.contains(e));
        expect(boxes.map((b) => [b.getAttribute("data-help"), b.getAttribute("aria-label")])).toEqual([[key, FEES.cashSwitch]]);
        expect(helpLine(key)).toBeTruthy();
        // The row takes no press of its own: only the box flips the switch.
        expect(row.listeners.size).toBe(0);
        expect([...boxes[0]!.listeners.keys()]).toEqual(["change"]);
        (boxes[0] as unknown as { checked: boolean }).checked = off;
        press(boxes[0]!, "change");
        await settle();
        expect(x.w.fees!.co[x.c.id]!.cashOff === true).toBe(!off);
      });
    }
  }, 120_000);
});

describe("the fee sheet over a lesson", () => {
  /** The lesson's layer as it stands with a sheet of class `sheet` on screen, its top at `top` of 800. */
  async function layer(sheet: string | null, width: number, open: () => void): Promise<{ over: boolean; card: string[]; max: string }> {
    return withMiniDom(
      async (root) => {
        const find = (sel: string): MiniEl | null => {
          const want = sel.split(",").map((s) => s.trim().replace(/^\./, ""));
          return all(root).find((e) => cls(e).some((k) => want.includes(k))) ?? null;
        };
        (document as unknown as { querySelector: unknown }).querySelector = find;
        startLesson("what-a-load-is");
        open();
        const tree = () => h("div", null, h(LessonLayer, null), sheet === "explainsheet" ? h("section", { class: "explainsheet" }) : h(FeeSheet, null));
        draw(root, tree());
        await settle();
        const el = sheet ? find(`.${sheet}`) : null;
        if (sheet) {
          expect(el, sheet).toBeTruthy();
          el!.getBoundingClientRect = () => ({ left: 0, top: 480, right: width, bottom: 800, width, height: 320 });
        }
        draw(root, tree());
        await settle();
        const box = find(".lessonlayer")!;
        const card = find(".lessoncard")!;
        leaveLesson();
        return { over: cls(box).includes("over"), card: cls(card), max: String(card.style.maxHeight ?? card.getAttribute("style") ?? "") };
      },
      { width },
    );
  }

  for (const width of [375, 1280])
    it(`stands over it, in the room above it, exactly as over an explanation, at ${width} px`, async () => {
      const x = feesWorld(feesConfig(true), 9_803);
      at(x, "stopped");
      const none = await layer(null, width, () => undefined);
      expect(none.over).toBe(false);
      expect(none.card).not.toContain("oversheet");
      const fee = await layer("feesheet", width, () => openFeeSheet("stopped"));
      closeFeeSheet();
      const explain = await layer("explainsheet", width, () => void (S.explain = { key: "x" } as never));
      expect(fee).toEqual(explain);
      expect(fee.over).toBe(true);
      expect(fee.card).toEqual(expect.arrayContaining(["at-top", "oversheet"]));
    }, 120_000);

  it("the page's styles put the layer over the sheet's own, and leave it room", () => {
    const css = readFileSync(join(__dirname, "..", "src", "page.html"), "utf8");
    const z = (re: RegExp): number => Number(re.exec(css)![1]);
    expect(z(/:root:has\(\.feescrim\) \.lessonlayer\.over \{ z-index: (\d+)/)).toBeGreaterThan(z(/\n\.heroscrim \{[^}]*z-index: (\d+)/));
    expect(css).toMatch(/:root:has\(\.lessonlayer\) \.feescrim \{ place-items: end center; \}/);
    expect(css).toMatch(/:root:has\(\.lessonlayer\) \.feesheet \{ max-height: 60dvh; \}/);
  });
});

describe("the feed's line at the token's launch", () => {
  const WEEKLY = { "token.airdrop.logbook.enabled": false };
  const MINTED = { "token.airdrop.logbook.paidLocked": false };
  const CASES: [string, EconomyConfig][] = [...BOTH, ["paid by the week", applyLevers(GAME_RUN, WEEKLY)], ["paid by milestone", applyLevers(GAME_RUN, MINTED)]];
  for (const [name, cfg] of CASES)
    it(`${name}: what of the airdrop has landed, as the engine paid it`, () => {
      const x = beta(cfg);
      const heard: string[] = [];
      const was = x.w.listener;
      x.w.listener = (e: GameEvent) => void (e.kind === "launched" && heard.push(launchLine(x.w, [x.c, null]), String(isLaunch(x.w))));
      const cash0 = x.w.ledger.balance(companyAccount(x.c.id));
      launchToken(x.w);
      const a = x.c.airdrop!;
      const k = cfg.token.airdrop;
      expect(a.totalFd).toBeGreaterThan(1_000);
      const [line, launch] = heard as [string, string];
      expect(launch).toBe("true");
      expect(line).toMatch(/^FD is live on the exchange\. /);
      expect(line).not.toContain("quarter");
      if (k.logbook.enabled && k.logbook.paidLocked) {
        // Its beta cash is cut to what it may keep, and all of the share is in the account beside it.
        expect(x.w.ledger.balance(companyAccount(x.c.id))).toBeGreaterThanOrEqual(a.totalFd - 0.01);
        expect(a.unlockedFd + a.lockedFd!).toBeCloseTo(a.totalFd, 1);
        expect(line).toContain(`All of your airdrop is in your cash: ${pct(a.unlockedFd / a.totalFd)} of it can be sold. You can only spend the rest in the game until the Logbook's milestones unlock it.`);
      } else {
        expect(a.lockedFd).toBe(undefined);
        expect(x.w.ledger.balance(companyAccount(x.c.id))).toBeLessThan(cash0 + a.totalFd);
        expect(line).toContain(`${pct(a.unlockedFd / a.totalFd)} of your airdrop has been paid. ${k.logbook.enabled ? "You get the rest as you reach the Logbook's milestones" : `The rest comes in weekly slices, one for each week you handle at least ${k.loadsPerWeek} loads`}.`);
      }
      // A later season's airdrop comes under the same event, with FD long live.
      heard.length = 0;
      expect(k.laterSeasons.length).toBeGreaterThan(0);
      seasonAirdrop(x.w);
      expect(heard[1]).toBe("false");
      expect(heard[0]).toContain("Another season's airdrop has been split among the companies");
      expect(heard[0]).not.toMatch(/live on the exchange|Your airdrop|your cash/);
      x.w.listener = was;
    }, 120_000);

  it("a company with no share is told of none, and the page draws the line from here", () => {
    const x = beta(GAME_CONFIG);
    x.c.authority.status = "revoked";
    launchToken(x.w);
    expect(x.c.airdrop ?? null).toBe(null);
    expect(launchLine(x.w, [x.c, undefined])).toBe("FD is live on the exchange. No share of the airdrop went to your company.");
    expect(launchLine(x.w, [null])).toBe("FD is live on the exchange.");
    const main = readFileSync(join(__dirname, "..", "src", "main.tsx"), "utf8");
    expect(main).toContain("push(s, launchLine(w, [s.carrier ?? s.player, s.brokerage]), \"warn\");");
  }, 120_000);
});

describe("a bill with the owner's switch off", () => {
  let x: FeesWorld;
  beforeAll(() => {
    x = feesWorld(feesConfig(true), 9_804);
  }, 120_000);
  const STOPS = /unpaid at (midnight when it's due|that midnight)[^.]*(stops|stopped)[^.]* until you press Pay/;

  it("each line says it goes unpaid at its midnight and the company stops until the press, and none that it waits", () => {
    const lines = [PAID_HOW, FEES.launchPays(false, true), FEES.launchPays(false, false), FEES.creditShort("$1.00", "$5.00", false), FEES.stepDue(28, false)];
    for (const s of lines) {
      expect(s).toMatch(STOPS);
      expect(s).not.toMatch(/waits? for your press/);
    }
    // The toast as the switch goes off, and the notice of a bill due within the day, which says what a stop is.
    expect(FEES.cashNowOff).toBe("Off. If your credit doesn't cover a bill when it's due, you stop until you press Pay.");
    expect(FEES.dueSoon("$5.00", "500", "Thu")).toMatch(/until you press Pay\. While it's stopped, your trucks can't take new loads\.$/);
    const help = helpLine("fees.cashOff")!;
    expect(help).toContain("stop the company at midnight until you press Pay");
    expect(help).toContain("Moves no money.");
    expect(help.length).toBeLessThanOrEqual(HELP_MAX);
    // With the switch on nothing of it is said: the cash pays the rest.
    for (const s of [FEES.launchPays(true, true), FEES.creditShort("$1.00", "$5.00", true), FEES.stepDue(28, true)]) expect(s).not.toMatch(STOPS);
  });

  it("the engine does it to a bill credit only partly covers, with the cash there, and the screens say so before it", async () => {
    const { w, c, g } = x;
    const r = w.fees!.co[c.id]!;
    w.ledger.post(w.t, "faucet:test", companyAccount(c.id), 50_000, "test:cash");
    at(x, "coming");
    expect(setFeeFromCash(w, c, false)).toBe(null);
    const bill = feeWeekBill(w, c)!.peak.usd;
    r.credit = Math.round(bill * 50) / 100;
    await withMiniDom(async (root) => {
      S.tab = "money";
      openFees();
      draw(root, h("div", null, h(FeeNotice, null), h(FeesPage, null)));
      await settle();
      const t = root.textContent;
      expect(t).toContain(PAID_HOW);
      expect(t).toContain(FEES.creditShort(usdc(r.credit), usdc(bill), false));
      expect(t).toContain(FEES.stepDue(w.cfg.token.fees.weekDays, false));
    });
    const credit = r.credit;
    r.next = dayOf(w.t, w.cfg) + 1;
    const d = dayOf(w.t, w.cfg);
    while (dayOf(w.t, w.cfg) === d) g.stepHour();
    expect(r.dueUsd).toBeCloseTo(bill - credit, 2);
    expect(feeView(w, c)!.state).toBe("stopped");
    expect(w.ledger.balance(companyAccount(c.id))).toBeGreaterThan(10_000);
    expect(payFee(w, c, "fd")).toBe(null);
    expect(feeView(w, c)!.state).not.toBe("stopped");
  }, 120_000);
});

describe("the Guide on the token's launch", () => {
  for (const [name, cfg] of BOTH) {
    it(`${name}: what FD leaving the game is charged, the allowance's charge or the early-sale tax`, () => {
      const x = beta(cfg);
      launchToken(x.w);
      x.w.token.poolUsd = 50_000;
      x.w.token.floorUsd = 0;
      const ex = cfg.token.exchange;
      const t = guide(cfg, "roadmap");
      expect(ex.allowance.enabled).toBe(cfg === GAME_CONFIG);
      if (ex.allowance.enabled) {
        x.w.token.launchDay = dayOf(x.w.t, x.w.cfg) - ex.launchFee.days;
        x.w.ledger.post(x.w.t, "faucet:test", companyAccount(x.c.id), 20_000, "test:cash");
        expect(sellableFd(x.w, x.c)).toBeGreaterThan(100);
        const rate = quoteSale(x.w, x.c, 100).penaltyRate;
        expect(allowanceRate(x.w, x.c, 100, ex.sellFeePct)).toBe(rate);
        expect(launchTaxRate(x.w) === 0 || ex.allowance.enabled).toBe(true);
        expect(t).toContain(`FD can only leave the game through the bridge, with its timer and, on FD sold beyond your company's allowance, a charge of ${pct(rate)}.`);
        expect(t).not.toContain("its tax");
      } else {
        expect(launchTaxRate(x.w)).toBeGreaterThan(0);
        expect(t).toContain("FD can only leave the game through the bridge, with its timer and its tax.");
        expect(t).not.toContain("allowance");
      }
    }, 120_000);

    it(`${name}: the opening auction, whose one price is the launch price where there are bids`, () => {
      const k = cfg.token.launch.auction;
      expect(k.enabled).toBe(true);
      const x = beta(cfg);
      x.c.usd.wallet = k.capUsd * 2;
      expect(bidAuction(x.w, x.c, k.capUsd + 1)).toContain("the auction's limit is $");
      expect(bidAuction(x.w, x.c, k.capUsd)).toBe(null);
      const seed = cfg.token.launch.seedUsd + x.w.token.treasury.seedEscrowUsd;
      launchToken(x.w);
      const au = x.w.token.auction!;
      expect(au.fd).toBeLessThanOrEqual(k.trancheFd);
      expect(x.w.token.launchPriceUsd).toBe(au.priceUsd);
      expect(x.w.token.poolUsd).toBeCloseTo(seed + k.capUsd * k.poolShare, 6);
      const t = guide(cfg, "token");
      expect(t).toContain(
        `The opening auction takes bids in dollars before the launch, at most $${n(k.capUsd)} a person, for up to ${n(k.trancheFd)} FD at one price for everyone. If there are bids, that price becomes the launch price instead, and the pool opens at it with ${k.poolShare >= 1 ? "" : `${pct(k.poolShare)} of `}the dollars bid on top of the season's.`,
      );
      // Where it is off a bid is refused, and the page has no line on it.
      const off = applyLevers(cfg, { "token.launch.auction.enabled": false });
      expect(guide(off, "token")).not.toMatch(/auction/i);
      expect(guide(applyLevers(cfg, { "token.launch.auction.poolShare": 0.8 }), "token")).toContain("with 80% of the dollars bid on top");
    }, 120_000);

    it(`${name}: no share of the airdrop for a company being wound up, or with its authority revoked, on launch day`, () => {
      const share = (set: (x: FeesWorld) => void): number => {
        const x = beta(cfg);
        set(x);
        launchToken(x.w);
        return x.c.airdrop?.totalFd ?? 0;
      };
      expect(share(() => undefined)).toBeGreaterThan(1_000);
      expect(share((x) => (x.c.authority.status = "revoked"))).toBe(0);
      expect(share((x) => (x.c.liquidatingSince = dayOf(x.w.t, x.w.cfg)))).toBe(0);
      // Suspended is neither: it has its share.
      expect(share((x) => (x.c.authority.status = "suspended"))).toBeGreaterThan(1_000);
      expect(guide(cfg, "token")).toContain("A company that's being liquidated on launch day, or whose authority is still revoked that day, doesn't get any.");
    }, 120_000);
  }
});

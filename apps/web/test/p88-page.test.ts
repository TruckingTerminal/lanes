import "./seed.js";
import { readFileSync } from "node:fs";
import { h } from "preact";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { companyAccount, type Company, type World } from "@lanes/engine";
import { vetShutsAll } from "../src/brokerdesk.js";
import { POLICY, policyOthers } from "../src/copy.js";
import { DESK } from "../src/copy-broker.js";
import { AHEAD_ON_TODAY, FEES, PAID_HOW } from "../src/copy-fees.js";
import { SALE } from "../src/copy-sale.js";
import { closureTakes, fdc, feeView, windingHolds } from "../src/feeview.js";
import { HELP } from "../src/helplines.js";
import { TestGame } from "../src/game.js";
import { recorderOf } from "../src/pro/recorder.js";
import { hearRecords } from "../src/hear.js";
import { S } from "../src/state.js";
import { closedForfeitLine, closeFees, closeFeeSheet, closeLines, forfeitShares, noticeWords, sheetWords } from "../src/ui/FeeNotice.js";
import { DispatcherCard } from "../src/ui/panels/Dispatcher.js";
import { Staff } from "../src/ui/panels/Staff.js";
import { at, feesConfig, feesWorld, type FeesWorld } from "./fees-a-world.js";
import { all, draw, settle, withMiniDom } from "./minidom.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P88: the fee words said once and true to the engine (a bill left for the button, a week ahead on
 * today's trucks, everything a close takes and forfeits, said before it happens), the settings a closure refuses shut
 * beforehand, the top bar's authority pill on a phone, the recorder's row every day from the join, and a new world's
 * vetting and safety lines.
 */

let x: FeesWorld;
beforeAll(() => {
  x = feesWorld(feesConfig(true), 8_803, 24);
}, 300_000);
afterEach(() => {
  closeFeeSheet();
  closeFees();
  at(x, "calm");
  S.game = x.g as never;
});

const cash = (w: World, c: Company) => w.ledger.balance(companyAccount(c.id));
function cashTo(w: World, c: Company, fd: number): void {
  const now = cash(w, c);
  if (fd > now) w.ledger.post(w.t, "faucet:test", companyAccount(c.id), fd - now, "test:cash");
  else if (fd < now) w.ledger.post(w.t, companyAccount(c.id), "sink:test", now - fd, "test:cash");
}
const helpText = (key: string, arg?: string): string => {
  const e = (HELP as Record<string, unknown>)[key];
  const line = typeof e === "object" && e !== null ? (e as { line: unknown }).line : e;
  return typeof line === "function" ? (line as (a?: string) => string)(arg) : String(line);
};

describe("how a bill is paid, said in one place", () => {
  it("with the cash switched off, the coming and due-soon band and the feed say that only credit or a press pays it", () => {
    for (const s of [FEES.coming("$5.00", "500", "Thu", "6 days"), FEES.dueSoon("$5.00", "500", "Thu"), FEES.feedComing("$5.00", "Thu"), FEES.feedDueSoon("$5.00", "2 days")]) expect(s).toContain(PAID_HOW);
    expect(PAID_HOW).not.toMatch(/taken from|comes out of/);
  });

  it("a week ahead is priced on today's trucks; where the week's most is higher, the band says the rest stays due", () => {
    expect(helpText("fees.payWeek", "$5.00")).toContain(AHEAD_ON_TODAY);
    at(x, "coming");
    const v = feeView(x.w, x.c)!;
    const words = noticeWords(v, x.c.name).lines.join(" ");
    expect(words.includes(FEES.aheadOnToday)).toBe(v.bill !== null && v.bill.peak.usd > v.bill.today.usd + 0.005);
  });
});

describe("what a close takes, said before it happens", () => {
  it("the stopped band holds to the price and the closing day; the sheet says all of a close, with the range today", () => {
    at(x, "stopped");
    cashTo(x.w, x.c, 1_234);
    const v = feeView(x.w, x.c)!;
    const band = noticeWords(v, x.c.name).lines;
    expect(band.length).toBe(2);
    expect(band[1]).toContain("the company closes at the start of");
    const f = closureTakes(x.w, v)!;
    expect(band.join(" ")).not.toContain("forfeit");
    const sheet = sheetWords(v, x.c.name, false).folds.find((d) => d.title === FEES.foldClose)!.lines;
    for (const l of closeLines(v)) expect(sheet).toContain(l);
    expect(closeLines(v)).toContain(FEES.closeWould(fdc(f.withFleetFd.scrapFd), fdc(f.withFleetFd.firstPriceFd), f.hasFleet));
    for (const spendOnly of [true, false]) {
      expect(FEES.closeForfeit("50%", "50%", spendOnly)).toMatch(/50% is burned for good, and 50% goes to the haulers' pot/);
      expect(FEES.closeForfeit("50%", "50%", spendOnly)).toContain("cash-outs that are still waiting");
    }
    expect(FEES.stoppedCloses("Thu Mar 8", "25 days")).toContain("next week's bill is due");
  });

  it("in the red with nothing to sell, it says nothing would be left over", () => {
    at(x, "stopped");
    cashTo(x.w, x.c, -40);
    const v = feeView(x.w, x.c)!;
    expect(closureTakes(x.w, v)!.withFleetFd).toEqual({ firstPriceFd: 0, scrapFd: 0 });
    expect(closeLines(v)).toContain(FEES.closeWould("0", "0", false));
  });

  it("while wound up the closed line says what is still to be forfeited; once shut, that it was", () => {
    at(x, "winding");
    cashTo(x.w, x.c, 900);
    const v = feeView(x.w, x.c)!;
    const line = closedForfeitLine(v)!;
    expect(line).toBe(FEES.closedForfeit(fdc(900), windingHolds(x.w, x.c).trucks, false, ...forfeitShares()));
    expect(line.includes("what its trucks still sell for")).toBe(windingHolds(x.w, x.c).trucks);
    const taken = (y: typeof v) => sheetWords(y, x.c.name, false).folds[0]!;
    expect(taken(v)).toMatchObject({ title: FEES.foldTakes });
    expect(taken(v).lines).toContain(line);
    expect(taken(v).lines).not.toContain(FEES.closedForfeited(...forfeitShares()));
    at(x, "closed");
    const shut = feeView(x.w, x.c)!;
    expect(closedForfeitLine(shut)).toBeNull();
    expect(taken(shut)).toMatchObject({ title: FEES.foldLost });
    expect(taken(shut).lines).toContain(FEES.closedForfeited(...forfeitShares()));
  });

  it("a cash-out waiting at the close is said to be forfeited, never handed back", () => {
    expect(SALE.heldClosed).toContain("forfeited");
    expect(SALE.heldClosed).not.toMatch(/back to you|returned to/);
  });
});

describe("settings a closure refuses are shut beforehand", () => {
  it("auto-staff's box and the dispatcher's styles and home steps are aria-disabled while closed, open while running", async () => {
    await withMiniDom(async (root) => {
      const shut = (key: string) => all(root).filter((e) => e.getAttribute("data-help") === key).map((e) => e.getAttribute("aria-disabled"));
      for (const s of ["calm", "closed"] as const) {
        at(x, s);
        draw(root, h("div", null, h(Staff, null), h(DispatcherCard, null)));
        await settle();
        const want = s === "closed" ? "true" : null;
        const auto = shut("staff.autoStaff");
        expect(auto.length, s).toBeGreaterThan(0);
        for (const a of auto) expect(a, `auto-staff ${s}`).toBe(want);
        for (const key of ["desk.homeLess", "desk.homeMore"]) for (const a of shut(key)) expect(a, `${key} ${s}`).toBe(want);
        const styles = all(root).filter((e) => (e.getAttribute("class") ?? "").includes("deskstylename")).map((e) => e.parentNode as unknown as { getAttribute(k: string): string | null });
        for (const b of styles) expect(b.getAttribute("aria-disabled"), `style ${s}`).toBe(want);
        if (s === "closed") {
          const box = all(root).find((e) => e.getAttribute("data-help") === "staff.autoStaff")!;
          expect(box.hasAttribute("disabled")).toBe(false);
          expect(box.getAttribute("data-help-shut")).toBe(FEES.refusedClosed);
        }
      }
    });
  });
});

describe("the top bar on a phone", () => {
  const page = readFileSync(new URL("../src/page.html", import.meta.url), "utf8");
  const bar = readFileSync(new URL("../src/ui/TopBar.tsx", import.meta.url), "utf8");
  it("the authority's pill says one word, and the weekday and gaps make its room", () => {
    expect(bar).toContain('<span class="phone-only">Revoked</span>');
    expect(page).toContain(".topbar:has(.authpill) .clockday { display: none; }");
    expect(page).toContain(".topbar:has(.authpill) { gap: 4px; }");
  });
  it("a long fee sheet scrolls inside the screen", () => {
    expect(page).toContain(".feesheet { max-height: calc(100dvh - 32px); overflow-y: auto;");
  });
});

describe("the recorder", () => {
  it("keeps a row for every day from the join, with no day missing", async () => {
    const g = await TestGame.create(undefined, undefined, 71, GAME_RUN);
    g.onEvent((e) => hearRecords(g.w, e));
    for (let hr = 0; hr < 13; hr++) g.stepHour();
    const D = g.w.cfg.time.gameMinutesPerDay;
    const join = Math.floor(g.w.t / D);
    g.join("Quiet Day Freight", "oo", "DAL");
    for (let hr = 0; hr < 4 * 24; hr++) g.stepHour();
    const days = recorderOf(g.w)!.r1Days.map((r) => r.day);
    const today = Math.floor(g.w.t / D);
    expect(days[0]).toBe(join);
    expect(days).toEqual(Array.from({ length: days.length }, (_, i) => join + i));
    expect(days.at(-1)).toBeGreaterThanOrEqual(today - 1);
  }, 240_000);
});

describe("who else picks the safety options", () => {
  const cfg = (on: boolean, standIns: number, perMonth: number) => ({ population: { humansOnly: { enabled: on, standIns, standInsPerMonth: perMonth, standInsCap: 40 } } });
  it("nobody, in a test world no stand-in ever comes to; the stand-ins where any comes; people without stand-ins; the game's companies with the switch off", () => {
    expect(policyOthers({ cfg: cfg(true, 0, 0), standIns: {}, companies: [{ human: true }] })).toBe(POLICY.others.none);
    expect(policyOthers({ cfg: cfg(true, 0, 2), standIns: {}, companies: [{ human: true }] })).toBe(POLICY.others.standIns);
    expect(policyOthers({ cfg: cfg(true, 3, 0), standIns: {}, companies: [{ human: true }, { human: false }] })).toBe(POLICY.others.standIns);
    expect(policyOthers({ cfg: cfg(true, 0, 0), companies: [{ human: true }] })).toBe(POLICY.others.people);
    expect(policyOthers({ cfg: cfg(false, 0, 0), standIns: {}, companies: [{ human: true }] })).toBe(POLICY.others.game);
  });
});

describe("a brokerage's vetting in a world whose authorities are all new", () => {
  it("says a vetted load waits where no carrier passes yet, and nothing where one does", () => {
    const w = x.w;
    const since = new Map(w.companies.map((c) => [c.id, c.authority.since]));
    try {
      expect(vetShutsAll(w, 0)).toBe(false);
      const day = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
      for (const c of w.companies) c.authority.since = day;
      expect(vetShutsAll(w, 1)).toBe(true);
      expect(vetShutsAll(w, 2)).toBe(true);
      const old = w.companies.find((c) => c.role === "carrier" && c.authority.status === "active" && c.liquidatingSince === null && c.retiredDay === undefined)!;
      old.authority.since = day - w.cfg.fraud.vetting.standard.minAuthorityDays;
      expect(vetShutsAll(w, 1)).toBe(false);
    } finally {
      for (const c of w.companies) c.authority.since = since.get(c.id)!;
    }
    expect(DESK.vetShut("Standard")).toContain("Open");
    expect(DESK.hotTeam).toContain("team");
  });
});

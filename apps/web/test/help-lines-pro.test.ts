import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { h } from "preact";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { HELP, helpLine } from "../src/helplines.js";
import { HELP_PRO } from "../src/help/pro.js";
import { S } from "../src/state.js";
import { ConfirmSheet } from "../src/ui/Confirm.js";
import { LockedRow } from "../src/ui/pro/LockedRow.js";
import { CashKept, cashKept } from "../src/ui/pro/CashKept.js";
import { DidLog } from "../src/ui/pro/DidLog.js";
import { BIDS_PAGE, BidsPro } from "../src/ui/pro/BidsPro.js";
import { AheadPro } from "../src/ui/pro/AheadPro.js";
import { HaulsPro } from "../src/ui/pro/HaulsPro.js";
import { LotPro } from "../src/ui/pro/LotPro.js";
import { MarketsPro } from "../src/ui/pro/MarketsPro.js";
import { PayersPro } from "../src/ui/pro/PayersPro.js";
import { RivalPro } from "../src/ui/pro/RivalPro.js";
import { ProFold } from "../src/ui/pro/ProFold.js";
import { PAID, R3, R3_F, R4, R4_F, R5, R5_F, R6, R6_F, recorderOf } from "../src/pro/recorder.js";
import { TrialLast } from "../src/ui/pro/TrialLast.js";
import { RackBody } from "../src/ui/Rack.js";
import { menuRows, TopBar } from "../src/ui/TopBar.js";
import { openPro, openReport } from "../src/ui/pro/route.js";
import { keepSearch } from "../src/pro/lotwatch.js";
import { at, browserBits, pastWorld, proWorld, putAway, stand, type FeesWorld, type ProStand } from "./pro-world.js";
import { byKey, guardScreens, type Screen } from "./helpguard.js";
import { all, draw, MiniEl, paperCanvas, press, settle } from "./minidom.js";

/**
 * The help-line guard for LANES Pro (helpguard.ts): its doors in the menu and on More, the Pro page in each state with its
 * question before a week is paid for, and the fold and the locked row later screens use.
 */
let x: FeesWorld;
const was = { game: S.game, tab: S.tab };
beforeAll(() => {
  browserBits();
  x = proWorld(6_464);
  x.c.firstHandBidDay = 0;
}, 240_000);
afterAll(() => {
  putAway();
  Object.assign(S, was);
});

/** The company's record as the recorder has it, or an empty one. */
const blankOwn = (): object => recorderOf(x.w)?.own.get(x.c.id) ?? { bids: [], loads: [], loadMonths: [], waiting: [], truckDays: [], truckWeeks: [], cash: [] };

/** A short log by hand, about two trucks. */
function twoTrucksLog({ w, c }: FeesWorld): void {
  const note = (truckId: number, ago: number) => ({ kind: "reposition", via: "order", t: w.t - ago * 60, truckId, hub: c.homeHub, emptyMi: 120, costFd: 90 });
  w.dispatchLog = { byCompany: { [c.id]: [note(1, 20), note(2, 8)] as never } };
}

const page = (s: ProStand, then?: (root: MiniEl) => void, due = false) => async (root: MiniEl) => {
  putAway();
  paperCanvas();
  S.game = x.g as never;
  at(x, due ? "stopped" : "calm");
  stand(x, s);
  (document as unknown as { body: MiniEl }).body = root;
  S.tab = "more";
  openPro();
  draw(root, h("div", null, h(RackBody, null), h(ConfirmSheet, null)));
  await settle();
  then?.(root);
  await settle();
};

const SCREENS: Screen[] = [
  { name: "The Pro page, on the included week", show: page("trial"), back: "back", note: "pro" },
  { name: "The Pro page, a week paid for", show: page("paid"), back: "back", note: "pro" },
  { name: "The Pro page, lapsed", show: page("lapsed"), back: "back", note: "pro" },
  { name: "The Pro page, switched on by hand", show: page("handOn"), back: "back", note: "pro" },
  {
    name: "The Pro page, its button shut while a fee is due",
    show: page("lapsed", (root) => expect(byKey(root, "pro.pay").getAttribute("data-help-shut")).toBeTruthy(), true),
    back: "back",
    note: "pro",
  },
  {
    name: "The Pro page, the question before a week is paid for",
    show: async (root) => {
      await page("lapsed", (r) => press(byKey(r, "pro.pay")))(root);
      expect(byKey(root, "confirm.go")).toBeTruthy();
      expect(byKey(root, "confirm.cancel")).toBeTruthy();
    },
    back: "back",
    note: null,
  },
  {
    name: "LANES Pro's doors, in the menu and on More",
    show: async (root) => {
      await page("trial")(root);
      S.tab = "more";
      draw(root, h("div", null, h(TopBar, null), h(RackBody, null)));
      await settle();
      expect(all(root).filter((e) => e.getAttribute("data-help") === "pro.door").length).toBe(2);
    },
    back: null,
  },
  {
    name: "My regular report, the newest letter and an older one open, its door on More, and the way back from a screen it opened",
    show: async (root) => {
      const y = pastWorld(7_452, 46);
      // A truck of another carrier's on the lot, and a search it fits.
      const truck = y.w.trucks.find((t) => t.companyId > 0 && t.companyId !== y.c.id)!;
      y.w.listings.push({ id: y.w.listings.length + 1, truckId: truck.id, sellerId: truck.companyId, formerOwnerId: 0, status: "open", askFd: 30_000, floorFd: 20_000, stepFd: 1_000, listedDay: 1 } as never);
      // A truck that stood for two of its days.
      const own = recorderOf(y.w)!.own.get(y.c.id)!;
      for (const d of own.truckDays.slice(-4)) for (let i = 0; i < d.v.length; i += R5_F) d.v[i + R5.idle] = 24;
      putAway();
      paperCanvas();
      S.game = y.g as never;
      stand(y, "paid");
      keepSearch(y.w, y.c, { tier: null, trailer: null, price: 1e9, miles: null });
      (document as unknown as { body: MiniEl }).body = root;
      S.tab = "more";
      draw(root, h(RackBody, null));
      await settle();
      expect([byKey(root, "pro.reportDoor"), byKey(root, "pro.door")].every(Boolean)).toBe(true);
      openReport();
      draw(root, h("div", null, h(RackBody, null)));
      await settle();
      for (const d of all(root).filter((e) => e.localName === "details" && (e.getAttribute("class") ?? "").includes("pro-letterfold"))) {
        d.open = true;
        press(d, "toggle");
      }
      await settle();
      expect(["pro.letter", "pro.reportMove", "pro.reportCash", "pro.reportIn", "pro.reportOut", "pro.reportOwed", "pro.reportPaid", "pro.reportProfit", "pro.reportRate", "pro.reportIdle", "pro.reportFuel", "pro.reportDue"].filter((k) => !byKey(root, k))).toEqual([]);
    },
    back: "back",
    note: "report",
  },
  {
    name: "A Pro fold and a locked row",
    show: async (root) => {
      await page("trial")(root);
      draw(root, h("div", null, h(ProFold, { k: "bids", title: "Your bids, round by round", locked: "", body: () => null }), h(LockedRow, { k: "months", line: "Older months are in Pro." })));
      await settle();
      expect([byKey(root, "pro.fold"), byKey(root, "pro.see")].every(Boolean)).toBe(true);
      // The dispatcher's log with its pick of a truck, Julia's word on the last day of an included week, and the kept cash line.
      twoTrucksLog(x);
      x.c.pro = { paidThrough: (Math.floor(x.w.t / 1440) + 1) * 1440, kind: "trial", asleep: [] };
      draw(root, h("div", null, h(DidLog, { c: x.c }), h(TrialLast, null), h(CashKept, { v: cashKept(x.w, x.c)!, bal: 5_000 })));
      await settle();
      expect([byKey(root, "pro.didTruck"), byKey(root, "pro.see"), byKey(root, "pro.cash")].every(Boolean)).toBe(true);
      delete x.w.dispatchLog;
    },
    back: null,
  },
  {
    name: "Rates' fold of past rates and the fold of your bids, open",
    show: async (root) => {
      await page("paid")(root);
      // Two pages of bids by hand, about two cleared rounds.
      const row = (round: number): number[] => Object.assign(new Array<number>(R3_F).fill(0), { [R3.round]: round, [R3.truck]: 1, [R3.d]: 1, [R3.rate]: 200, [R3.winRate]: -1, [R3.why]: -1, [R3.bookNow]: 250 });
      const day = Math.floor(x.w.t / 1440) - 1;
      const own = { ...blankOwn(), bids: [{ day, v: [1, 2].flatMap((r) => Array.from({ length: BIDS_PAGE }, () => row(r))).flat() }] };
      recorderOf(x.w)!.own.set(x.c.id, own as never);
      draw(root, h("div", null, h(MarketsPro, { eq: "van", lanes: [], ratio: String }), h(BidsPro, null)));
      await settle();
      for (const d of all(root).filter((e) => e.localName === "details")) {
        d.open = true;
        press(d, "toggle");
      }
      await settle();
      press(byKey(root, "pro.older"));
      await settle();
      expect(["pro.city", "pro.ratio", "pro.round", "pro.newer", "pro.span", "pro.win"].filter((k) => !byKey(root, k))).toEqual([]);
    },
    back: null,
  },
  {
    name: "A Pro fold and a locked row: the folds on Staff, on Intel and on a carrier's page there, open",
    show: async (root) => {
      await page("paid")(root);
      // Two pages of trucks' loads by hand, an invoice lost, and a bid another carrier won.
      const day = Math.floor(x.w.t / 1440) - 1;
      const rival = x.w.companies.find((c) => c.role === "carrier" && c.id !== x.c.id)!;
      const load = (i: number): number[] => Object.assign(new Array<number>(R4_F).fill(0), { [R4.day]: day, [R4.truck]: i + 1, [R4.driver]: i + 1, [R4.by]: 1, [R4.payer]: rival.id, [R4.loadedMi]: 400, [R4.gross]: 900, [R4.fuel]: 200, [R4.profit]: 700, [R4.paid]: i ? PAID.paid : PAID.lost, [R4.owedHeld]: i ? 0 : 900, [R4.recv]: 1, [R4.paidDay]: day - 1, [R4.dueDay]: day });
      const bid = Object.assign(new Array<number>(R3_F).fill(0), { [R3.round]: 1, [R3.truck]: 1, [R3.d]: 1, [R3.rate]: 200, [R3.winRate]: 190, [R3.winner]: rival.id, [R3.why]: -1, [R3.bookNow]: 250 });
      recorderOf(x.w)!.own.set(x.c.id, { ...blankOwn(), loads: Array.from({ length: 25 }, (_, i) => load(i)), bids: [{ day, v: bid }] } as never);
      draw(root, h("div", null, h(HaulsPro, null), h(PayersPro, null), h(RivalPro, { c: rival })));
      await settle();
      for (const d of all(root).filter((e) => e.localName === "details")) {
        d.open = true;
        press(d, "toggle");
      }
      await settle();
      press(byKey(root, "pro.next"));
      await settle();
      expect(["pro.days", "pro.by", "pro.before", "pro.haulProfit", "pro.haulEmpty", "pro.haulCost", "pro.payRate", "pro.payDays", "pro.payLate", "pro.payLost", "pro.lostLoads", "pro.lostRate", "pro.lostBid"].filter((k) => !byKey(root, k))).toEqual([]);
    },
    back: null,
  },
  {
    name: "A Pro fold and a locked row: the folds on Finance and on the Dealer, open",
    show: async (root) => {
      await page("paid")(root);
      // An invoice and forty trucks gone from the lot by hand, and a truck of another carrier's listed now.
      const day = Math.floor(x.w.t / 1440);
      x.w.receivables.push({ id: 9_999_999, payer: 0, faucet: "faucet:test", payeeId: x.c.id, holder: x.c.id, amountFd: 1_200, dueDay: day + 9 });
      const rec = recorderOf(x.w)!;
      const was0 = rec.lot;
      rec.lot = Array.from({ length: 40 }, (_, i) => [i + 1, i % 2, i % 3, i % 3, 300_000, day - 9, day - 1, 40_000, 50_000]);
      const truck = x.w.trucks.find((t) => t.companyId > 0 && t.companyId !== x.c.id)!;
      x.w.listings.push({ id: x.w.listings.length + 1, truckId: truck.id, sellerId: truck.companyId, formerOwnerId: 0, status: "open", askFd: 30_000, floorFd: 20_000, stepFd: 1_000, listedDay: day - 3 } as never);
      try {
        draw(root, h("div", null, h(AheadPro, { above: true }), h(LotPro, null)));
        await settle();
        for (const d of all(root).filter((e) => e.localName === "details")) {
          d.open = true;
          press(d, "toggle");
        }
        await settle();
        const price = all(root).filter((e) => e.getAttribute("data-help") === "pro.lotPick")[2]! as MiniEl & { value: string };
        price.value = "90000";
        press(price, "input");
        await settle();
        for (const b of all(root).filter((e) => e.getAttribute("data-help") === "pro.next")) press(b);
        await settle();
        expect(["pro.aheadNow", "pro.aheadLow", "pro.aheadEnd", "pro.aheadIn", "pro.aheadOut", "pro.lotPick", "pro.lotClear", "pro.lotSee", "pro.lotNow", "pro.lotGone", "pro.lotTypical", "pro.lotDays", "pro.lotAsk", "pro.lotFirst", "pro.before"].filter((k) => !byKey(root, k))).toEqual([]);
      } finally {
        x.w.listings.pop();
        x.w.receivables.pop();
        rec.lot = was0;
      }
    },
    back: null,
  },
  {
    name: "A Pro fold and a locked row: Finance's with four weeks on record, its guess and its next truck",
    show: async (root) => {
      await page("paid")(root);
      const y = pastWorld(7_451, 32);
      // The day taken out of its cash record, put back as the day before it: a guess needs all four weeks.
      const cash = recorderOf(y.w)!.own.get(y.c.id)!.cash;
      const i = Array.from({ length: cash.length / R6_F }, (_, j) => j * R6_F).find((j) => cash[j + R6.day] === y.gone - 1)!;
      cash.splice(i + R6_F, 0, ...cash.slice(i, i + R6_F).map((v, j) => (j === R6.day ? y.gone : v)));
      S.game = y.g as never;
      stand(y, "paid");
      draw(root, h(AheadPro, { above: true }));
      await settle();
      const d = all(root).find((e) => e.localName === "details")!;
      d.open = true;
      press(d, "toggle");
      await settle();
      expect(["pro.aheadGuess", "pro.aheadPayback", "pro.aheadBuy", "pro.aheadLease"].filter((k) => !byKey(root, k))).toEqual([]);
    },
    back: null,
  },
];

describe("help lines: LANES Pro", () => guardScreens(SCREENS, []));

describe("help lines: every control written in Pro's files names its line", () => {
  const here = dirname(fileURLToPath(import.meta.url));
  for (const f of ["ProPage.tsx", "LockedRow.tsx", "ProFold.tsx", "DidLog.tsx", "TrialLast.tsx", "MarketsPro.tsx", "BidsPro.tsx", "HaulsPro.tsx", "Spans.tsx", "LotPro.tsx", "ReportPro.tsx", "ReportDoor.tsx"]) {
    it(f, () => {
      const src = readFileSync(join(here, "..", "src", "ui", "pro", f), "utf8");
      const tags = [...src.matchAll(/<(?:Btn|Switch|button|summary|input|select|textarea)\b(?:[^>{]|\{(?:[^{}]|\{[^{}]*\})*\})*>/g)].map((m) => m[0]);
      expect(tags.length).toBeGreaterThan(0);
      expect(tags.filter((t) => !/\bhelp\b/.test(t))).toEqual([]);
    });
  }
  it("the lines are in the registry, and the menu's row sits before the report form with its own mark", () => {
    for (const k of Object.keys(HELP_PRO)) {
      expect(k in HELP, k).toBe(true);
      expect(helpLine(k, "1,250.55")!.length, k).toBeLessThanOrEqual(140);
    }
    const rows = (pro: boolean) => menuRows({ fs: false, fsOn: false, backToLive: true, pro }).map((r) => r.label);
    expect(rows(true)).toEqual(["Title screen", "School", "Wiki", "LANES Pro", "Report a bug or an idea", "Back to the live world"]);
    expect(rows(false)).toEqual(["Title screen", "School", "Wiki", "Report a bug or an idea", "Back to the live world"]);
  });
});

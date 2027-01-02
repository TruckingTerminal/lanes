import "./seed.js";
import { h } from "preact";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GAME_CONFIG } from "../src/game.js";
import { closedMonths, monthReport, shownReport } from "../src/books.js";
import { MONEY } from "../src/copy.js";
import { didEarlierLines, didLines } from "../src/limitsui.js";
import { monthBridge } from "../src/ui/MonthReport.js";
import { feed, S } from "../src/state.js";
import { ProDoor } from "../src/ui/pro/ProPage.js";
import { ProPage } from "../src/ui/pro/ProPage.js";
import { openPro, proPageOpen } from "../src/ui/pro/route.js";
import { LockedRow } from "../src/ui/pro/LockedRow.js";
import { Menu } from "../src/ui/TopBar.js";
import { browserBits, drawScreen, isPro, noTrucks, type PastWorld, pastWorld, proWorld, putAway, sameCashDays, SCREENS, setSwitch, stand, type FeesWorld } from "./pro-world.js";
import { all, draw, withMiniDom } from "./minidom.js";

/**
 * With LANES Pro off (token.pro.enabled false, as it is on the page today), nothing of it is drawn on any main screen: no
 * element has a class, an id or a help line of Pro's, no text has the word "Pro", and each screen's markup is, to the
 * character, what the same screen draws with Pro on once Pro's own marked elements are taken out of it. Every screen is
 * drawn at a laptop's width and a phone's. What this can't see: something drawn both with the switch on and with it off that
 * carries none of Pro's marks and doesn't say "Pro". For that, the same drawings are compared with the ones main's files
 * make, by hand, when a round of Pro is reviewed.
 */
let x: FeesWorld;
let past: PastWorld | null = null;
const was = { game: S.game, tab: S.tab };
beforeAll(() => {
  browserBits();
  x = proWorld(6_262);
  x.c.firstHandBidDay = 0;
  x.c.delivered = 1;
  sameCashDays(x);
}, 240_000);
afterAll(() => {
  putAway();
  Object.assign(S, was);
});

const PRO_TAG = /(?:class|id|data-help|data-screen)="(?:[^"]* )?pro(?:[-." ])/;

describe("Pro off: nothing of it on any main screen", () => {
  it("is off in the page's own rules", () => {
    expect(GAME_CONFIG.token.pro.enabled).toBe(false);
  });

  for (const width of [1280, 375])
    for (const name of Object.keys(SCREENS)) {
      it(`${name}, ${width} px`, async () => {
        for (const s of ["trial", "lapsed"] as const) {
          stand(x, s);
          // Drawn once first, so anything a screen says on its first visit alone is said before the two are compared.
          setSwitch(x.w, false);
          await drawScreen(name, { width });
          const off = await drawScreen(name, { width });
          expect(off.html.length).toBeGreaterThan(50);
          expect(off.html).not.toMatch(PRO_TAG);
          expect(off.text).not.toMatch(/\bPro\b/);
          setSwitch(x.w, true);
          const on = await drawScreen(name, { width, strip: true });
          expect(on.html).toBe(off.html);
        }
      });
    }

  it("the doors: one in the menu and one on More with Pro on, and none with it off", async () => {
    const doors = async () => [(await drawScreen("topbar")).html, (await drawScreen("more")).html].map((m) => m.split('data-help="pro.door"').length - 1);
    setSwitch(x.w, true);
    expect(await doors()).toEqual([1, 1]);
    setSwitch(x.w, false);
    expect(await doors()).toEqual([0, 0]);
  });

  for (const width of [1280, 375])
    it(`with months, a log and a cash record behind the company, its Money, its brokerage's and its dispatcher's log show all they did, ${width} px`, async () => {
      const p = (past ??= pastWorld(7_442));
      const game = S.game;
      try {
        S.game = p.g as never;
        setSwitch(p.w, false);
        const session = [{ day: 1, cash: 50_000 }, { day: 2, cash: 48_000 }];
        feed(p.g as never).history = session;
        for (const s of ["paid", "lapsed"] as const) {
          stand(p, s);
          const n = (html: string, what: string) => html.split(what).length - 1;
          for (const view of ["carrier", "brokerage"] as const) {
            p.g.inView = view as never;
            await drawScreen("money", { width });
            const money = await drawScreen("money", { width });
            expect(money.html).not.toMatch(PRO_TAG);
            expect(money.text).not.toMatch(/\bPro\b/);
            const months = closedMonths(p.w, view === "carrier" ? p.c : p.bro);
            expect(months.length).toBeGreaterThanOrEqual(3);
            for (const m of months) expect(money.text).toContain(monthBridge(shownReport(monthReport(m))).heading);
            if (view === "carrier") {
              expect(money.text).toContain(MONEY.cashDays(session.length + 1));
              expect(n(money.html, "<polyline")).toBeGreaterThan(0);
              expect(money.text).not.toContain("recorded, so the line");
            }
          }
          p.g.inView = "carrier" as never;
          const desk = await drawScreen("fleet", { width });
          expect(desk.html).not.toMatch(PRO_TAG);
          const log = [...didLines(p.w, p.c), ...didEarlierLines(p.w, p.c)];
          expect(log.length).toBe(15);
          for (const l of log) expect(desk.text).toContain(l.replace(/\s+/g, " ").trim());
        }
      } finally {
        S.game = game;
      }
    }, 600_000);

  for (const width of [1280, 375])
    it(`with a record behind the company, Rates, and Loads as cards, with a truck to book and with none, and as its table, ${width} px`, async () => {
      const p = (past ??= pastWorld(7_442));
      const game = S.game;
      try {
        S.game = p.g as never;
        for (const s of ["paid", "lapsed"] as const) {
          stand(p, s);
          const views: [string, () => Promise<{ html: string; text: string }>, () => Promise<{ html: string; text: string }>][] = [
            ["rates", () => drawScreen("rates", { width }), () => drawScreen("rates", { width, strip: true })],
            ["the board", () => drawScreen("loads", { width }), () => drawScreen("loads", { width, strip: true })],
            ["the board with no truck", () => noTrucks(p, () => drawScreen("loads", { width })), () => noTrucks(p, () => drawScreen("loads", { width, strip: true }))],
          ];
          // A phone has no table.
          if (width === 1280) views.push(["the table", () => drawScreen("loads", { width, table: true }), () => drawScreen("loads", { width, table: true, strip: true })]);
          for (const [what, plain, bare] of views) {
            setSwitch(p.w, false);
            await plain();
            const off = await plain();
            expect(off.html, what).not.toMatch(PRO_TAG);
            expect(off.text, what).not.toMatch(/\bPro\b|Markets over time|Your bids/);
            setSwitch(p.w, true);
            expect((await bare()).html, what).toBe(off.html);
            // And with it on there is something of Pro's to take out.
            expect((await plain()).html, what).toMatch(PRO_TAG);
          }
        }
      } finally {
        setSwitch(p.w, false);
        S.game = game;
      }
    }, 600_000);

  for (const width of [1280, 375])
    it(`with a record behind the company, Staff, Intel's front and another carrier's page, Finance for the carrier and the brokerage, and the Dealer, ${width} px`, async () => {
      const p = (past ??= pastWorld(7_442));
      const game = S.game;
      const intel = S.intel;
      try {
        S.game = p.g as never;
        const other = p.w.companies.find((c) => c.role === "carrier" && c.id !== p.c.id)!;
        for (const s of ["paid", "lapsed"] as const) {
          stand(p, s);
          for (const [what, screen, card] of [["staff", "staff", null], ["intel", "intel", null], ["a carrier's page", "intel", other.id], ["finance", "finance", null], ["the brokerage's finance", "finance", null], ["the dealer", "market", null]] as const) {
            (p.g as unknown as { inView: string }).inView = what === "the brokerage's finance" ? "brokerage" : "carrier";
            const view = (strip = false) => ((S.intel = { ...intel, card, back: null }), drawScreen(screen, { width, strip }));
            setSwitch(p.w, false);
            await view();
            const off = await view();
            if (card !== null) expect(off.text).toContain(other.name);
            expect(off.html, what).not.toMatch(PRO_TAG);
            // The economy report on Intel names a tractor, the Highway Pro, and the Dealer sells one.
            expect(off.text.replace(/Highway Pro/g, ""), what).not.toMatch(/\bPro\b|Trucks and people|Who pays you|Loads you lost|further ahead|lot's history/);
            setSwitch(p.w, true);
            expect((await view(true)).html, what).toBe(off.html);
            expect((await view()).html, what).toMatch(PRO_TAG);
          }
        }
      } finally {
        setSwitch(p.w, false);
        (p.g as unknown as { inView: string }).inView = "carrier";
        S.game = game;
        S.intel = intel;
      }
    }, 600_000);

  it("the Pro page can't be opened, and its own pieces draw nothing", async () => {
    setSwitch(x.w, false);
    S.tab = "fleet";
    openPro();
    expect([S.tab, proPageOpen()]).toEqual(["fleet", false]);
    await withMiniDom((root) => {
      draw(root, h("div", null, h(ProDoor, null), h(LockedRow, { k: "a", line: "A line." })));
      expect(root.textContent).toBe("");
      draw(root, h(Menu, null));
      expect(all(root).filter(isPro)).toEqual([]);
      draw(root, h(ProPage, null));
      expect(all(root).filter(isPro)).toEqual([]);
    });
  });
});

import "./seed.js";
import { h, type ComponentChild } from "preact";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { checkpointHash, companyAccount, creditScore, decodeWorld, encodeWorld, type Company, type World } from "@lanes/engine";
import { booksState, closedMonths, monthReport, notesState, restoreNotes, shownReport } from "../src/books.js";
import { MONEY } from "../src/copy.js";
import { PRO } from "../src/copy-pro.js";
import { cutExtras } from "../src/cuts.js";
import { weekdayDate } from "../src/format.js";
import { didEarlierLines, didLines, didLog } from "../src/limitsui.js";
import { nextGoal, pace } from "../src/nexttruck.js";
import { trialLastDay } from "../src/pro/gate.js";
import { cashLine, cashSpan } from "../src/pro/readers.js";
import { R6_F, recorderOf } from "../src/pro/recorder.js";
import { returnFor, saveVisit } from "../src/returncard.js";
import { feed, S } from "../src/state.js";
import { trophiesOf } from "../src/trophies.js";
import { Sparkline } from "../src/ui/bits.js";
import { DispatcherDid } from "../src/ui/LimitsUI.js";
import { CompanySoFar } from "../src/ui/Milestones.js";
import { MONTH_TOP_DAYS, monthBridge, MonthReports } from "../src/ui/MonthReport.js";
import { BrokerMoney } from "../src/ui/panels/Brokerage.js";
import { Money } from "../src/ui/panels/Money.js";
import { FREE_DAYS } from "../src/ui/pro/CashKept.js";
import { closePro, openPro, proOpenedFrom, proPageOpen } from "../src/ui/pro/route.js";
import { RackBody } from "../src/ui/Rack.js";
import { browserBits, drawScreen, markup, pastWorld, putAway, SCREENS, setSwitch, stand, type PastWorld, type ProStand } from "./pro-world.js";
import { all, draw, type MiniEl, paperCanvas, press, settle, withMiniDom } from "./minidom.js";

/**
 * LANES Pro's second page round: the three free screens that are shorter without Pro and fuller with it (the closed
 * months, the dispatcher's log, the cash line), on a world that has more of each than a company without Pro is shown, and
 * Julia's word on the last day of an included week.
 */
const DAY = 1440;
/** Any class, id or help line of Pro's in a drawing. */
const PRO_TAG = /(?:class|id|data-help|data-screen)="(?:[^"]* )?pro(?:[-." ])/;
const WITHOUT: readonly ProStand[] = ["lapsed", "lapsedPaid", "never", "handOff"];
const WITH: readonly ProStand[] = ["trial", "paid", "handOn"];
let x: PastWorld;
let base: { t: number; log: World["dispatchLog"]; cash: number[] };
const was = { game: S.game, tab: S.tab };
const today = () => Math.floor(x.w.t / DAY);
const own = () => recorderOf(x.w)!.own.get(x.c.id)!;
/** The days a page open for a while has in its own line, as main.tsx feeds it. */
const SESSION = [{ day: 1, cash: 41_000 }, { day: 2, cash: 43_500 }, { day: 3, cash: 39_250 }];

beforeAll(() => {
  browserBits();
  x = pastWorld();
  base = { t: x.w.t, log: structuredClone(x.w.dispatchLog), cash: [...own().cash] };
}, 600_000);
afterEach(() => {
  S.game = x.g as never;
  x.g.inView = "carrier" as never;
  x.w.t = base.t;
  x.w.dispatchLog = structuredClone(base.log);
  own().cash = [...base.cash];
  setSwitch(x.w, true);
  stand(x, "lapsed");
  putAway();
  localStorage.removeItem("lanes.prolast.v1");
});
afterAll(() => void Object.assign(S, was));

const cls = (e: MiniEl): string[] => (e.getAttribute("class") ?? "").split(" ");
const byClass = (root: MiniEl, k: string): MiniEl[] => all(root).filter((e) => cls(e).includes(k));
const keyed = (root: MiniEl, k: string): MiniEl[] => all(root).filter((e) => e.getAttribute("data-help") === k);
const rows = (root: MiniEl): string[] => byClass(root, "pro-row").map((e) => e.getAttribute("id")!);
const text = (e: MiniEl): string => e.textContent.replace(/\s+/g, " ").trim();
/** Whether an element stands inside a fold that is shut, `root` being the whole drawing. */
function folded(root: MiniEl, el: MiniEl): boolean {
  return all(root).some((d) => d.localName === "details" && !d.open && all(d).slice(1).includes(el) && !all(d.childNodes.find((n) => (n as MiniEl).localName === "summary") as MiniEl).includes(el));
}
/** A tree drawn in a state, twice, so what a screen says on its first visit alone is past; `then` reads it. */
async function shown<T>(s: ProStand | "off", tree: () => ComponentChild, then: (root: MiniEl) => T | Promise<T>): Promise<T> {
  setSwitch(x.w, s !== "off");
  stand(x, s === "off" ? "lapsed" : s);
  return withMiniDom(async (root) => {
    paperCanvas();
    (document as unknown as { body: MiniEl }).body = root;
    draw(root, tree() as never);
    await settle();
    return then(root);
  });
}
const heads = (c: Company): string[] => closedMonths(x.w, c).map((m) => monthBridge(shownReport(monthReport(m))).heading.split(" · ")[0]!);

describe("the world these tests read", () => {
  it("has more of each than a company without Pro is shown", () => {
    expect(closedMonths(x.w, x.c).length).toBeGreaterThanOrEqual(3);
    expect(closedMonths(x.w, x.bro).length).toBeGreaterThanOrEqual(3);
    const log = didLog(x.w, x.c);
    expect(log.length).toBeGreaterThan(15);
    expect(new Set(log.map((l) => l.truckId)).size).toBe(2);
    expect(log.at(-1)!.t).toBeLessThan(x.w.t - 3 * DAY);
    expect(cashLine(own()).days.length).toBeGreaterThan(40);
    expect(cashLine(own()).days.some((d) => d.day === x.gone)).toBe(false);
  });
});

// First of the tests that draw, so the first drawing of each part in this file is between two readings of the copy.
describe("drawing them", () => {
  it("leaves the world's copy and the record as they were, with Pro on, ended and off", async () => {
    // Money asks the engine for every company's credit score, with Pro or not, and the engine keeps them: asked once before.
    for (const c of x.w.companies) creditScore(x.w, c);
    const hash = async () => `${await checkpointHash(encodeWorld(x.w, cutExtras(x.w)))} ${JSON.stringify(own())}`;
    for (const s of ["lapsed", "paid", "never", "off"] as const)
      for (const view of ["carrier", "brokerage"] as const) {
        x.g.inView = view as never;
        setSwitch(x.w, s !== "off");
        stand(x, s === "off" ? "lapsed" : s);
        const before = await hash();
        await shown(s, () => h("div", null, h(view === "carrier" ? Money : BrokerMoney, null), h(DispatcherDid, { c: x.c })), async () => expect((await hash()) === before, `${s}, ${view}`).toBe(true));
        expect((await hash()) === before, `${s}, ${view}, put away`).toBe(true);
      }
  }, 240_000);
});

describe("the closed months", () => {
  const months = () => h("div", null, h(MonthReports, { part: "top" }), h(MonthReports, { part: "past" }));
  /** Each card's heading, top card first, and whether it stands in the fold. */
  const cards = (root: MiniEl) => byClass(root, "monthcard").map((e) => ({ head: text(all(e).find((y) => y.localName === "h3")!), fold: folded(root, e), vs: byClass(e, "monthvs").map(text) }));
  for (const who of ["carrier", "brokerage"] as const)
    for (const [when, after] of [["in the week after a close", 3], ["later in the month", MONTH_TOP_DAYS + 9]] as const)
      it(`${who}, ${when}: without Pro the last closed month against the one before and one row; with Pro or with the switch off every month`, async () => {
        x.g.inView = who as never;
        const c = who === "carrier" ? x.c : x.bro;
        x.w.t = (closedMonths(x.w, c)[0]!.closedDay + after) * DAY;
        const h0 = heads(c);
        const top = after <= MONTH_TOP_DAYS;
        const off = await shown("off", months, (root) => ({ html: markup(root), cards: cards(root) }));
        expect(off.cards.map((k) => [k.head, k.fold])).toEqual(h0.map((t, i) => [t, !(top && i === 0)]));
        expect(off.html).not.toMatch(PRO_TAG);
        for (const s of WITH) expect(await shown(s, months, (root) => markup(root)), s).toBe(off.html);
        for (const s of WITHOUT) {
          const on = await shown(s, months, (root) => ({ cards: cards(root), rows: rows(root), past: keyed(root, "month.past").length, inFold: byClass(root, "pro-row").map((e) => folded(root, e)), text: text(root) }));
          expect(on.cards, s).toEqual([off.cards[0]]);
          expect(on.cards[0]!.vs, s).toEqual(off.cards[0]!.vs);
          expect([on.rows, on.inFold, on.past], s).toEqual([["pro-row-months"], [false], top ? 0 : 1]);
          expect(on.text, s).toContain(PRO.lockedMonths);
        }
      });

  it("one closed month: no row, since nothing is older", async () => {
    const books = booksState(x.w)!.byCompany.get(x.c.id)!;
    const had = books.closed;
    try {
      for (const [n, want] of [[1, []], [2, ["pro-row-months"]], [0, []]] as const) {
        books.closed = had.slice(had.length - n);
        expect(closedMonths(x.w, x.c).length).toBe(n);
        expect(await shown("lapsed", months, rows), `${n} closed`).toEqual(want);
      }
    } finally {
      books.closed = had;
    }
  });
});

describe("the dispatcher's log", () => {
  const log = () => h(DispatcherDid, { c: x.c });
  const lines = (root: MiniEl) => all(root).filter((e) => e.localName === "p").map((e) => e.textContent);

  it("with the switch off: five lines and the ten before them, out of the 14 days", async () => {
    const want = [...didLines(x.w, x.c), ...didEarlierLines(x.w, x.c)];
    expect(want.length).toBe(15);
    await shown("off", log, (root) => {
      expect(lines(root)).toEqual(want);
      expect(all(root).filter((e) => e.localName === "details").map((d) => lines(d))).toEqual([want.slice(5)]);
      expect(markup(root)).not.toMatch(PRO_TAG);
    });
  });

  it("without Pro: the last day's lines and each truck's newest round of bids, in the same words, and the row under them", async () => {
    const whole = didLog(x.w, x.c);
    const last = new Map<number, number>();
    for (const l of whole) if (l.round !== null) last.set(l.truckId, Math.max(last.get(l.truckId) ?? -1, l.round));
    expect(last.size).toBe(2);
    const want = whole.filter((l) => l.t >= x.w.t - DAY || (l.round !== null && l.round === last.get(l.truckId))).map((l) => l.s);
    expect(want.length).toBeLessThanOrEqual(15);
    expect(want.length).toBeLessThan(whole.length);
    for (const s of WITHOUT)
      await shown(s, log, (root) => {
        expect(lines(root), s).toEqual(want);
        expect([rows(root), keyed(root, "pro.didTruck").length], s).toEqual([["pro-row-did"], 0]);
        expect(text(root)).toContain(PRO.lockedDid);
      });
  });

  // Logs written by hand, for what a played one holds by chance alone.
  type Entry = NonNullable<World["dispatchLog"]>["byCompany"][number][number];
  type Bid = Extract<Entry, { kind: "bid" }>;
  const truckIds = () => [...new Set(didLog(x.w, x.c).map((l) => l.truckId))].sort((a, b) => a - b);
  /** An empty run the truck made: a line of its own that never folds. `ago` in hours. */
  const run = (truckId: number, ago: number): Entry => ({ kind: "reposition", via: "order", t: x.w.t - ago * 60, truckId, hub: x.c.homeHub, emptyMi: 120, costFd: 90 }) as Entry;
  /** A truck's round of bids: `won` or not, then the carriers that took the others. */
  const round = (truckId: number, ago: number, won: boolean, to: string[], dropped = 0): Entry[] => {
    const like = Object.values(base.log!.byCompany).flat().find((e): e is Bid => e.kind === "bid")!;
    const bid = (k: number, r: Partial<Bid>): Entry => {
      const { lostTo: _l, ...rest } = structuredClone(like);
      return { ...rest, t: x.w.t - ago * 60, round: Math.round(10_000 - ago), truckId, loadId: 900_000 + k, ...r };
    };
    return [...to.map((name, k) => bid(k, { result: "lost", lostTo: { companyId: 1, rate: 1.23, name } })), ...Array.from({ length: dropped }, (_, k) => bid(50 + k, { result: "lost" })), ...(won ? [bid(99, { result: "won" })] : [])];
  };
  const put = (...entries: Entry[]): void => {
    const d = structuredClone(base.log!);
    d.byCompany[x.c.id] = entries.sort((a, b) => a.t - b.t);
    if (d.record) d.record[x.c.id] = [];
    x.w.dispatchLog = d;
  };
  const free = () => shown("lapsed", log, (root) => ({ lines: lines(root), row: rows(root).length, fold: all(root).filter((e) => e.localName === "details").flatMap((d) => lines(d)).length }));
  /** The whole log's lines by their places in it. */
  const at = (...places: number[]) => places.map((i) => didLog(x.w, x.c)[i]!.s);

  it("without Pro, a truck's last round stays whatever its age, won with every line it points at or lost with who won, among the other trucks' lines of the day", async () => {
    const [a, b] = truckIds() as [number, number];
    put(run(b, 3), run(a, 20), run(b, 30), ...round(b, 50, false, ["Tanya Silva Transport"]), ...round(a, 60, true, ["Kirkland Bros."], 2), run(a, 70), ...round(a, 100, true, []), ...round(b, 110, false, ["Somebody Older"]));
    const whole = didLog(x.w, x.c).map((l) => l.s);
    expect(whole.length).toBe(9);
    const got = await free();
    // The two runs of the day; not the one of 30 hours ago; the lost round; the won one with its named loss; nothing before.
    expect(got).toEqual({ lines: at(0, 1, 3, 4, 5), row: 1, fold: 0 });
    expect(got.lines[2]).toContain("lost to Tanya Silva Transport");
    expect(got.lines[3]).toContain("1 lost to another carrier and has its own line");
    expect(got.lines[4]).toContain("lost to Kirkland Bros.");
    await shown("paid", log, async (root) => expect(lines(root)).toEqual(whole));
  });

  it("without Pro, the day is 24 hours: a line of that age shows, one a minute older doesn't", async () => {
    const [a, b] = truckIds() as [number, number];
    put(run(a, 2), run(b, 24), run(a, 24 + 1 / 60), run(b, 47));
    expect(await free()).toEqual({ lines: at(0, 1), row: 1, fold: 0 });
  });

  it("without Pro, a day with no line still shows the newest one, and the trucks' last rounds with it", async () => {
    const [a, b] = truckIds() as [number, number];
    put(run(a, 30), run(b, 40));
    expect(await free()).toEqual({ lines: at(0), row: 1, fold: 0 });
    put(run(a, 30), run(b, 40), ...round(b, 60, false, ["Tanya Silva Transport"]));
    expect(await free()).toEqual({ lines: at(0, 2), row: 1, fold: 0 });
  });

  it("without Pro, fifteen lines at most: the day's oldest go first, a round goes whole, and the trucks' last rounds go last", async () => {
    const [a, b] = truckIds() as [number, number];
    const day = (n: number) => Array.from({ length: n }, (_, i) => run(i % 2 ? a : b, 1 + i));
    const first = (n: number) => Array.from({ length: n }, (_, i) => i);
    put(...day(18));
    expect(await free()).toEqual({ lines: at(...first(15)), row: 1, fold: 10 });
    put(...day(18), ...round(a, 60, true, ["Kirkland Bros."]));
    expect(await free()).toEqual({ lines: at(...first(13), 18, 19), row: 1, fold: 10 });
    // Truck a's round before its last, three lines of the same day: fourteen stand before it, so none of it shows.
    put(...round(a, 1, false, ["Tanya Silva Transport"]), ...Array.from({ length: 13 }, (_, i) => run(b, 2 + i)), ...round(a, 20, true, ["Kirkland Bros.", "Somebody Else"]));
    expect(didLog(x.w, x.c).length).toBe(17);
    expect(await free()).toEqual({ lines: at(...first(14)), row: 1, fold: 9 });
    // Seventeen trucks, each with a last round days ago, and two runs today: the fifteen newest rounds.
    put(run(a, 1), run(b, 2), ...Array.from({ length: 17 }, (_, i) => round(i + 1, 30 + i, false, [`Winner ${i}`])).flat());
    expect(await free()).toEqual({ lines: at(...first(17).slice(2)), row: 1, fold: 10 });
  });

  it("without Pro and with nothing older than a day, no row", async () => {
    const since = x.w.t - DAY;
    const kept = x.w.dispatchLog!;
    kept.byCompany[x.c.id] = kept.byCompany[x.c.id]!.filter((e) => e.t >= since).slice(0, 4);
    if (kept.record) kept.record[x.c.id] = [];
    expect(didLog(x.w, x.c).length).toBeGreaterThan(0);
    for (const s of ["lapsed", "never"] as const) expect(await shown(s, log, rows), s).toEqual([]);
    delete x.w.dispatchLog;
    await shown("lapsed", log, (root) => expect([rows(root), text(root)]).toEqual([[], "What the dispatcher didNothing yet."]));
  });

  it("with Pro: every line of the 14 days, and one truck's alone when it is picked", async () => {
    const whole = didLog(x.w, x.c);
    for (const s of WITH)
      await shown(s, log, async (root) => {
        const open = async () => {
          const d = all(root).find((e) => e.localName === "details");
          if (!d) return;
          d.open = true;
          press(d, "toggle");
          await settle();
        };
        await open();
        expect(lines(root), s).toEqual(whole.map((l) => l.s));
        expect(rows(root), s).toEqual([]);
        const pick = keyed(root, "pro.didTruck")[0]!;
        const opts = all(pick).filter((e) => e.localName === "option");
        // The trucks by the page's own numbers, as every line of the log names them, not the engine's ids.
        expect(opts.map((o) => o.textContent)).toEqual(["All trucks", "Truck 1", "Truck 2"]);
        expect(truckIds()).not.toEqual([1, 2]);
        for (const truckId of [...new Set(whole.map((l) => l.truckId))]) {
          (pick as unknown as { value: string }).value = String(truckId);
          press(pick, "change");
          await settle();
          await open();
          expect(lines(root), `${s}, truck ${truckId}`).toEqual(whole.filter((l) => l.truckId === truckId).map((l) => l.s));
          const named = opts.find((o) => o.getAttribute("value") === String(truckId))!.textContent;
          for (const l of lines(root)) expect(l).toContain(named);
        }
        (pick as unknown as { value: string }).value = "";
        press(pick, "change");
        await settle();
        await open();
        expect(lines(root).length).toBe(whole.length);
      });
  });

  it("in a world this page doesn't run as a test world, the log is the one it always was, the switch on or not", async () => {
    stand(x, "lapsed");
    const w = decodeWorld(encodeWorld(x.w), { cfg: x.w.cfg, net: x.w.net, feeds: x.w.feeds }).w;
    const c = w.companies[x.c.id - 1]!;
    S.game = { ...x.g, w, player: c, carrier: c } as never;
    await withMiniDom((root) => {
      draw(root, h(DispatcherDid, { c }));
      expect(lines(root).length).toBe(15);
      expect(markup(root)).not.toMatch(PRO_TAG);
    });
  });
});

describe("the cash line", () => {
  const money = () => h(Money, null);
  /** The fold that holds it: its label, the strokes drawn, and the words under it. */
  const fold = (root: MiniEl) => {
    const d = all(root).find((e) => e.localName === "details" && all(e).some((k) => k.getAttribute("data-help") === "money.cashFold"))!;
    return { d, text: text(d), strokes: all(d).filter((e) => e.localName === "polyline").map((e) => e.getAttribute("points")!.split(" ").length), svg: all(d).filter((e) => cls(e).includes("spark")).map((e) => markup(e)) };
  };
  const session = () => void (feed(x.g as never).history = SESSION.map((r) => ({ ...r })));

  it("with the switch off: this page's own days, as it drew them before", async () => {
    session();
    await shown("off", money, async (root) => {
      const bal = x.w.ledger.balance(companyAccount(x.c.id));
      const was = await withMiniDom((r2) => (draw(r2, h(Sparkline, { values: [...SESSION.map((r) => r.cash), bal], color: "var(--accent)" })), markup(r2.childNodes[0] as MiniEl)));
      const f = fold(root);
      expect(f.svg).toEqual([was]);
      expect(f.text).toContain(MONEY.cashDays(4));
      expect(rows(root)).toEqual([]);
    });
  });

  it(`without Pro: the last ${FREE_DAYS} days from the record, with the missing day said and left open, and the row in the fold`, async () => {
    session();
    const kept = cashLine(own()).days.filter((d) => d.day >= today() - FREE_DAYS + 1);
    const before = kept.filter((d) => d.day < x.gone).length;
    for (const s of WITHOUT)
      await shown(s, money, (root) => {
        const f = fold(root);
        expect(f.text, s).toContain(MONEY.cashDays(FREE_DAYS));
        expect([keyed(f.d, "pro.cash").length, keyed(f.d, "explain.fig").filter((e) => e.getAttribute("data-explain") === "money.trend").length], s).toEqual([1, 0]);
        expect(keyed(f.d, "pro.cash")[0]!.getAttribute("data-explain"), s).toBe("pro.cash");
        // Two strokes: the days before the missing one, and the days after it with today's cash.
        expect(f.strokes, s).toEqual([before, kept.length - before + 1]);
        expect(f.text, s).toContain(PRO.cashMissing(1, weekdayDate(x.gone)));
        expect(f.text, s).toContain(PRO.lockedCash(FREE_DAYS));
        const row = all(root).find((e) => e.getAttribute("id") === "pro-row-cash")!;
        expect(all(f.d).includes(row) && folded(root, row), s).toBe(true);
      });
  });

  it("with Pro: every day on record", async () => {
    session();
    const kept = cashLine(own()).days;
    const before = kept.filter((d) => d.day < x.gone).length;
    for (const s of WITH)
      await shown(s, money, (root) => {
        const f = fold(root);
        expect(f.text, s).toContain(MONEY.cashDays(today() - x.c.createdDay + 1));
        expect(f.strokes, s).toEqual([before, kept.length - before + 1]);
        expect(f.text, s).toContain(PRO.cashMissing(1, weekdayDate(x.gone)));
        expect(rows(root), s).toEqual([]);
      });
  });

  it("a missing day is never a zero: no stroke goes near the bottom for it, and its neighbours stand where they did", async () => {
    const pts = (root: MiniEl) => all(fold(root).d).filter((e) => e.localName === "polyline").flatMap((e) => e.getAttribute("points")!.split(" ").map((p) => p.split(",").map(Number)));
    const now = await shown("paid", money, pts);
    const days = cashLine(own()).days;
    const all1 = [...days.map((d) => ({ day: d.day, cash: d.cash })), { day: today(), cash: x.w.ledger.balance(companyAccount(x.c.id)) }];
    const lo = Math.min(...all1.map((d) => d.cash));
    const hi = Math.max(...all1.map((d) => d.cash));
    expect(now.length).toBe(all1.length);
    all1.forEach((d, i) => {
      expect(now[i]![0]).toBeCloseTo(((d.day - x.c.createdDay) / (today() - x.c.createdDay)) * 200, 0);
      expect(now[i]![1]).toBeCloseTo(44 - ((d.cash - lo) / (hi - lo)) * 40, 0);
    });
  });

  it("a page opened again has the same line: the record comes back with the world's copy, and this page's own days don't matter", async () => {
    session();
    const before = await shown("lapsed", money, (root) => fold(root));
    const notes = structuredClone(notesState(x.w).filter(([k]) => k === "pro.recorder"));
    const w = decodeWorld(encodeWorld(x.w, cutExtras(x.w)), { cfg: x.w.cfg, net: x.w.net, feeds: x.w.feeds }).w;
    restoreNotes(w, notes);
    const c = w.companies[x.c.id - 1]!;
    expect(cashSpan(recorderOf(w)!.own.get(c.id)!, today(), c.createdDay, FREE_DAYS)).toEqual(cashSpan(own(), today(), x.c.createdDay, FREE_DAYS));
    feed(x.g as never).history = [];
    const after = await shown("lapsed", money, (root) => fold(root));
    expect([after.text, after.svg]).toEqual([before.text, before.svg]);
  });

  it("thirty days or fewer on record: no row, and a whole run of days draws the line the page always drew", async () => {
    own().cash = base.cash.slice(-(8 * R6_F));
    const created = x.c.createdDay;
    try {
      x.c.createdDay = today() - 8;
      const days = cashLine(own()).days;
      const values = [...days.map((d) => d.cash), x.w.ledger.balance(companyAccount(x.c.id))];
      const plain = await withMiniDom((r) => (draw(r, h(Sparkline, { values, color: "var(--accent)" })), markup(r.childNodes[0] as MiniEl)));
      for (const s of ["lapsed", "paid"] as const)
        await shown(s, money, (root) => {
          const f = fold(root);
          expect([f.svg, rows(root).filter((r) => r.endsWith("cash"))], s).toEqual([[plain], []]);
          expect(f.text).toContain(MONEY.cashDays(9));
          expect(f.text).not.toContain("recorded");
        });
    } finally {
      x.c.createdDay = created;
    }
  });

  it("the span by hand: runs, gaps at its start, middle and end, and what is older", () => {
    const row = (day: number, cash: number) => [day, cash, 0, 0, 0];
    const o = { cash: [row(3, 10), row(4, 20), row(6, 30), row(8, 40)].flat() };
    expect(cashSpan(o, 10, 2, null)).toMatchObject({ from: 2, days: 9, missing: [2, 5, 7, 9], older: false });
    expect(cashSpan(o, 10, 2, null).runs.map((r) => r.map((d) => d.day))).toEqual([[3, 4], [6], [8]]);
    expect(cashSpan(o, 10, 2, 5)).toMatchObject({ from: 6, days: 5, missing: [7, 9], older: true });
    expect(cashSpan(null, 10, 10, null)).toEqual({ from: 10, days: 1, runs: [], missing: [], older: false });
    expect(cashSpan(null, 10, 7, 30)).toMatchObject({ from: 7, days: 4, missing: [7, 8, 9] });
  });
});

describe("what never narrows", () => {
  it("the months kept, the milestones, the return card, the company's records, the trophies and the next truck read the same in every state", async () => {
    saveVisit(x.w, x.c);
    const visit = JSON.parse(localStorage.getItem("lanes.lastVisit")!) as Record<string, unknown>;
    localStorage.setItem("lanes.lastVisit", JSON.stringify({ ...visit, t: x.w.t - 40 * DAY, day: today() - 40, monthClosedDay: null }));
    const read = async (s: ProStand | "off") => {
      setSwitch(x.w, s !== "off");
      stand(x, s === "off" ? "lapsed" : s);
      const company = await drawScreen("company", { strip: true });
      const book = await drawScreen("logbook", { strip: true });
      const soFar = await shown(s, () => h(CompanySoFar, null), text);
      return JSON.stringify({ months: [closedMonths(x.w, x.c), closedMonths(x.w, x.bro)], back: returnFor(x.w, x.c, false, 0), trophies: trophiesOf(x.w, x.c).map((t) => ({ ...t })), pace: pace(x.w, x.c), goal: nextGoal(x.w, x.c, null), company: company.text, book: book.text, soFar });
    };
    await read("off");
    const off = await read("off");
    expect(JSON.parse(off).back.month).not.toBeNull();
    expect(JSON.parse(off).company).toContain("Records");
    for (const s of [...WITHOUT, ...WITH]) expect(await read(s), s).toBe(off);
    localStorage.removeItem("lanes.lastVisit");
  });

  it("no screen shows two locked rows while its folds are shut, and Money holds two in all", async () => {
    for (const s of ["lapsed", "never"] as const) {
      for (const view of ["carrier", "brokerage"] as const) {
        x.g.inView = view as never;
        for (const name of Object.keys(SCREENS)) {
          const o = SCREENS[name]!;
          S.tab = o.tab ?? "fleet";
          o.open?.();
          await shown(s, () => (o.tree?.() ?? h(RackBody, null)) as ComponentChild, (root) => {
            const sight = byClass(root, "pro-row").filter((e) => !folded(root, e));
            expect(sight.length, `${view}, ${name}`).toBeLessThanOrEqual(1);
            if (name === "money") expect(rows(root), view).toEqual(view === "carrier" ? ["pro-row-cash", "pro-row-months"] : ["pro-row-months"]);
            if (name === "fleet" && view === "carrier") expect(rows(root)).toEqual(["pro-row-did"]);
          });
          o.close?.();
        }
      }
    }
  }, 240_000);

  it("the brokerage's Money: its last closed month and the row, and the month so far as it was", async () => {
    x.g.inView = "brokerage" as never;
    const count = (s: ProStand | "off") => shown(s, () => h(BrokerMoney, null), (root) => byClass(root, "monthcard").length);
    const n = closedMonths(x.w, x.bro).length;
    expect([await count("off"), await count("paid"), await count("lapsed")]).toEqual([n, n, 1]);
  });

  it("See Pro on each row opens the Pro page, whose Back names that row", async () => {
    for (const [k, tab, tree] of [["months", "money", () => h(Money, null)], ["cash", "money", () => h(Money, null)], ["did", "fleet", () => h(DispatcherDid, { c: x.c })]] as const) {
      S.tab = tab;
      await shown("lapsed", tree, (root) => {
        const row = all(root).find((e) => e.getAttribute("id") === `pro-row-${k}`)!;
        press(all(row).find((e) => e.getAttribute("data-help") === "pro.see")!);
        expect([proPageOpen(), proOpenedFrom()], k).toEqual([true, { tab, fees: null, row: k }]);
        closePro();
        expect([S.tab, proPageOpen()], k).toEqual([tab, false]);
      });
    }
  });
});

describe("the last day of an included week", () => {
  const ends = (inDays: number, kind: "trial" | "paid" | "test" = "trial") => void (x.c.pro = { paidThrough: (today() + inDays) * DAY, kind, asleep: [] });
  /** Money drawn and drawn again (the small DOM runs a draw's effects at the next), and whether Julia says it. */
  const visit = async (then?: (root: MiniEl) => Promise<void>, width = 1280): Promise<boolean> =>
    withMiniDom(async (root) => {
      paperCanvas();
      (document as unknown as { body: MiniEl }).body = root;
      S.tab = "money";
      draw(root, h(RackBody, null));
      await settle();
      const said = text(root).includes(PRO.last[0]);
      draw(root, h(RackBody, null));
      await settle();
      expect(text(root).includes(PRO.last[0])).toBe(said);
      if (said) for (const l of PRO.last) expect(text(root)).toContain(l);
      await then?.(root);
      return said;
    }, { width });

  it("is the day before Pro ends, for an included week alone", () => {
    for (const [inDays, kind, want] of [[1, "trial", true], [2, "trial", false], [0, "trial", false], [1, "paid", false], [1, "test", false]] as const) {
      ends(inDays, kind);
      expect(trialLastDay(x.w, x.c), `${kind}, ${inDays}`).toBe(want);
    }
    ends(1);
    x.w.t = (today() + 1) * DAY - 1;
    expect(trialLastDay(x.w, x.c)).toBe(true);
    x.w.t += 1;
    expect(trialLastDay(x.w, x.c)).toBe(false);
    x.w.t -= DAY;
    setSwitch(x.w, false);
    expect(trialLastDay(x.w, x.c)).toBe(false);
  });

  it("said on the day's first visit to Money, and never again for the company: not after a reload, and not in the world", async () => {
    ends(2);
    expect(await visit()).toBe(false);
    ends(1);
    const held = encodeWorld(x.w);
    expect(await visit()).toBe(true);
    expect(encodeWorld(x.w)).toBe(held);
    expect(await visit()).toBe(false);
    expect(Object.keys(JSON.parse(localStorage.getItem("lanes.prolast.v1")!) as object)).toEqual([`${x.w.seed}:${x.c.id}:${x.c.createdDay}|pro.last`]);
  });

  it("on a phone it counts as said once the sheet is up, not while Money is drawn behind the folded one", async () => {
    ends(1);
    const created = x.c.createdDay;
    const sheet = S.sheet;
    x.c.createdDay = created - 3;
    try {
      S.sheet = "strip";
      expect(await visit(undefined, 375)).toBe(true);
      expect(localStorage.getItem("lanes.prolast.v1")).toBeNull();
      expect(
        await visit(async (root) => {
          expect(localStorage.getItem("lanes.prolast.v1")).toBeNull();
          S.sheet = "half";
          for (let twice = 0; twice < 2; twice++) {
            draw(root, h(RackBody, null));
            await settle();
          }
          expect(text(root)).toContain(PRO.last[0]);
          expect(localStorage.getItem("lanes.prolast.v1")).not.toBeNull();
        }, 375),
      ).toBe(true);
      expect(await visit(undefined, 375)).toBe(false);
      // A laptop has no sheet to fold.
      x.c.createdDay = created - 4;
      S.sheet = "strip";
      expect(await visit()).toBe(true);
      expect(await visit()).toBe(false);
    } finally {
      x.c.createdDay = created;
      S.sheet = sheet;
    }
  });

  it("stands through a look at the Pro page and back, and not after another tab", async () => {
    ends(1);
    // Another company's word, so the one before doesn't count: the mark is by company and its first day.
    const created = x.c.createdDay;
    x.c.createdDay = created - 1;
    try {
      expect(
        await visit(async (root) => {
          const see = all(byClass(root, "pro-last")[0]!).find((e) => e.getAttribute("data-help") === "pro.see")!;
          press(see);
          draw(root, h(RackBody, null));
          await settle();
          expect([proPageOpen(), text(root).includes(PRO.last[0])]).toEqual([true, false]);
          closePro();
          draw(root, h(RackBody, null));
          await settle();
          expect(text(root)).toContain(PRO.last[0]);
          draw(root, h(RackBody, null));
          await settle();
          S.tab = "more";
          draw(root, h(RackBody, null));
          await settle();
          S.tab = "money";
          draw(root, h(RackBody, null));
          await settle();
          expect(text(root)).not.toContain(PRO.last[0]);
        }),
      ).toBe(true);
      x.c.createdDay = created - 2;
      expect(
        await visit(async (root) => {
          openPro("last");
          for (let twice = 0; twice < 2; twice++) {
            draw(root, h(RackBody, null));
            await settle();
          }
          expect(proPageOpen()).toBe(true);
          S.tab = "more";
          draw(root, h(RackBody, null));
          await settle();
          S.tab = "money";
          draw(root, h(RackBody, null));
          await settle();
          expect(proPageOpen()).toBe(false);
          expect(text(root)).not.toContain(PRO.last[0]);
        }),
      ).toBe(true);
    } finally {
      x.c.createdDay = created;
    }
  });
});

describe("the way back to a row", () => {
  /** Back from the Pro page to the log's row, with a hand-made row whose place the test sets; `then` is what happens in the half second after. */
  async function back(then: (o: { fire: (k: string) => void; row: { top: number; fold: { open: boolean } } }) => void): Promise<{ scrolls: number; open: boolean; left: number }> {
    setSwitch(x.w, true);
    stand(x, "lapsed");
    vi.useFakeTimers();
    try {
      return await withMiniDom(() => {
        const on = new Map<string, Set<() => void>>();
        let scrolls = 0;
        const row = { top: 300, fold: { open: false } };
        const el = {
          closest: () => ({ get open() { return row.fold.open; }, set open(v: boolean) { row.fold.open = v; }, parentElement: null }),
          getBoundingClientRect: () => ({ top: row.top, bottom: row.top + 70, height: 70 }),
          scrollIntoView: () => void scrolls++,
        };
        Object.assign(document, {
          getElementById: (id: string) => (id === "pro-row-did" ? el : null),
          addEventListener: (k: string, f: () => void) => void (on.get(k) ?? on.set(k, new Set()).get(k)!).add(f),
          removeEventListener: (k: string, f: () => void) => void on.get(k)?.delete(f),
        });
        globalThis.requestAnimationFrame = (f) => (f(0), 0);
        S.tab = "fleet";
        openPro("did");
        closePro();
        expect([S.tab, scrolls, row.fold.open]).toEqual(["fleet", 1, true]);
        then({ fire: (k) => on.get(k)?.forEach((f) => f()), row });
        vi.advanceTimersByTime(600);
        return { scrolls, open: row.fold.open, left: [...on.values()].reduce((n, l) => n + l.size, 0) };
      });
    } finally {
      vi.useRealTimers();
    }
  }

  it("the row is brought back once more if the screen moved it out of view by itself, and its fold is left as it is", async () => {
    expect(await back(({ row }) => void (row.top = 2_000))).toEqual({ scrolls: 2, open: true, left: 0 });
    expect(await back(() => undefined)).toEqual({ scrolls: 1, open: true, left: 0 });
    expect(await back(({ row }) => void Object.assign(row, { top: 2_000, fold: { open: false } }))).toEqual({ scrolls: 2, open: false, left: 0 });
  });

  it("not after a wheel, a touch, a press or a key, nor on another tab or for another company", async () => {
    for (const k of ["wheel", "touchstart", "touchmove", "pointerdown", "keydown"])
      expect(await back(({ fire, row }) => (fire(k), void (row.top = 2_000))), k).toEqual({ scrolls: 1, open: true, left: 0 });
    expect(await back(({ row }) => ((S.tab = "money"), void (row.top = 2_000)))).toMatchObject({ scrolls: 1 });
    expect(await back(({ row }) => ((x.g.inView = "brokerage" as never), void (row.top = 2_000)))).toMatchObject({ scrolls: 1 });
  });
});

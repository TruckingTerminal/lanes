import "./seed.js";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { h } from "preact";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as engine from "@lanes/engine";
import { checkpointHash, companyAccount, encodeWorld, type Company, type World } from "@lanes/engine";
import { closedMonths } from "../src/books.js";
import { cutExtras } from "../src/cuts.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { hearRecords } from "../src/hear.js";
import { didLog } from "../src/limitsui.js";
import { lastRound, roundLine } from "../src/roundresult.js";
import { proNow } from "../src/pro/gate.js";
import { recorderOf } from "../src/pro/recorder.js";
import { S } from "../src/state.js";
import { ConfirmSheet } from "../src/ui/Confirm.js";
import { DispatcherDid } from "../src/ui/LimitsUI.js";
import { MonthReports } from "../src/ui/MonthReport.js";
import { CashKept, cashKept } from "../src/ui/pro/CashKept.js";
import { BidsPro } from "../src/ui/pro/BidsPro.js";
import { AheadPro } from "../src/ui/pro/AheadPro.js";
import { HaulsPro } from "../src/ui/pro/HaulsPro.js";
import { LotPro } from "../src/ui/pro/LotPro.js";
import { MarketsPro } from "../src/ui/pro/MarketsPro.js";
import { PayersPro } from "../src/ui/pro/PayersPro.js";
import { RivalPro } from "../src/ui/pro/RivalPro.js";
import { ProPage } from "../src/ui/pro/ProPage.js";
import { TrialLast } from "../src/ui/pro/TrialLast.js";
import { ReportDoor } from "../src/ui/pro/ReportDoor.js";
import { ReportPage } from "../src/ui/pro/ReportPro.js";
import { openPro, openReport, proPageOpen, reportOpen } from "../src/ui/pro/route.js";
import { PENDING } from "../src/copy-pending.js";
import { PRO } from "../src/copy-pro.js";
import { browserBits, drawScreen, noTrucks, pastWorld, PRO_ON, proWorld, putAway, sameCashDays, SCREENS, setSwitch, stand, type FeesWorld } from "./pro-world.js";
import { all, draw, MiniEl, paperCanvas, press, settle, withMiniDom } from "./minidom.js";

/**
 * What never goes behind LANES Pro, held three ways: only the gate reads the engine's Pro and only the listed hosts read the
 * gate; each screen that must stay free reads the same with Pro, without it and with it off, once Pro's own elements are
 * taken out; and drawing the Pro page changes no world.
 */
const SRC = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [relative(SRC, p)] : [];
  });
}
const ALL = files(SRC);
const read = (f: string): string => readFileSync(join(SRC, f), "utf8");
/** The code of a file, its comments left out. */
const code = (f: string): string => read(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
/** The page's own files a file imports. */
function imports(f: string): string[] {
  return [...code(f).matchAll(/(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g)].map((m) => {
    const p = resolve(join(SRC, dirname(f)), m[1]!).replace(/\.js$/, "");
    const hit = [`${p}.ts`, `${p}.tsx`].find((q) => existsSync(q));
    return hit ? relative(SRC, hit) : m[1]!;
  });
}

/**
 * The screens that carry something of Pro today: the panel that draws the Pro page, its two doors, and the three screens
 * that are shorter without Pro (the closed months, on Money and on the brokerage's; the dispatcher's log; the cash line on
 * Money), and the four with a fold of Pro's at their foot: Rates; Loads, whose board and table each host "Your bids"; Staff;
 * and Intel, its front and another carrier's page each; then Finance, with a fold under its free 30 days of cash, and the
 * Dealer, with one at its foot.
 * Board.tsx, Loads.tsx and Intel.tsx are hosts with lines that must stay free; the drawn layer below holds those. A round that puts a part of Pro on a screen adds it.
 */
const HOSTS = ["ui/Rack.tsx", "ui/TopBar.tsx", "ui/More.tsx", "ui/MonthReport.tsx", "ui/LimitsUI.tsx", "ui/panels/Money.tsx", "ui/panels/Rates.tsx", "ui/panels/Loads.tsx", "ui/panels/Board.tsx", "ui/panels/Staff.tsx", "ui/panels/Intel.tsx", "ui/panels/Finance.tsx", "ui/panels/Dealer.tsx"];

/**
 * Never behind Pro: what it is, the files that show it (a name ending in / is a whole folder), those of them a later part of
 * Pro may stand on (`hosts`), and the screens it is drawn on here.
 */
const NEVER: { what: string; files: string[]; hosts: string[]; drawn: string[] }[] = [
  {
    what: "Julia's help and the guide",
    files: ["helplines.ts", "helptip.ts", "help/", "ui/HelpDoor.tsx", "ui/Explain.tsx", "explain.ts", "iuliia.ts", "ui/CaptionStrip.tsx", "ui/WhatNow.tsx", "ui/panels/Guide.tsx", "guide.ts", "guide/", "school/", "wiki/"],
    hosts: [],
    drawn: ["guide", "iuliia", "school", "fleet"],
  },
  { what: "the notice that a fee is due", files: ["ui/FeeNotice.tsx", "ui/FeeCard.tsx", "ui/panels/Fees.tsx", "feeview.ts", "copy-fees.ts"], hosts: ["ui/panels/Money.tsx"], drawn: ["topbar", "fees", "money"] },
  {
    what: "what a press or a cash-out costs and pays",
    files: ["ui/Confirm.tsx", "confirmspecs.ts", "cashout.ts", "saleview.ts", "ui/FdSale.tsx", "ui/panels/CashNow.tsx", "ui/ReserveCard.tsx", "ui/panels/Showroom.tsx", "ui/panels/Rolling.tsx"],
    hosts: ["ui/panels/Money.tsx", "ui/panels/Finance.tsx", "ui/panels/Dealer.tsx"],
    drawn: ["confirm", "money", "finance", "market"],
  },
  { what: "the economy's public figures", files: ["ui/panels/Economy.tsx", "ui/EconomyReport.tsx", "econreport.ts", "news.ts"], hosts: ["ui/panels/Intel.tsx"], drawn: ["economy", "intel"] },
  { what: "the three rivals and the week's race", files: ["rivals.ts", "copy-rivals.ts", "ranks.ts"], hosts: ["ui/panels/Intel.tsx", "ui/panels/Ranks.tsx"], drawn: ["intel", "ranks"] },
  { what: "who beat you last round", files: ["roundresult.ts", "bidresults.ts", "ui/RoundLine.tsx", "copy-round.ts", "board.ts", "ui/panels/Board.tsx"], hosts: ["ui/panels/Board.tsx"], drawn: ["loads", "fleet"] },
  { what: "where a load leaves you, in plain words", files: ["leaves.ts", "copy-leaves.ts", "haulwords.ts", "ui/HaulMark.tsx", "ui/panels/Board.tsx", "ui/CityPane.tsx"], hosts: ["ui/panels/Loads.tsx"], drawn: ["loads", "city"] },
];
const inList = (f: string, list: string[]): boolean => list.some((x) => (x.endsWith("/") ? f.startsWith(x) : f === x));
const proOwn = (f: string): boolean => f.startsWith("pro/") || f.startsWith("ui/pro/");
const readsPro = (f: string): string[] => imports(f).filter((i) => i === "pro/gate.ts" || i.startsWith("ui/pro/"));

describe("who reads Pro", () => {
  it("only the gate imports the engine's Pro, and only it writes Pro's orders", () => {
    const names = [...readFileSync(join(SRC, "../../../packages/engine/src/pro.ts"), "utf8").matchAll(/^export (?:const|function|interface|type) (\w+)/gm)].map((m) => m[1]!);
    expect(names).toContain("proStatus");
    expect(names.length).toBeGreaterThan(8);
    for (const n of names) if (n !== "ProStatus") expect(n in engine, n).toBe(true);
    const word = new RegExp(`\\b(?:${names.join("|")})\\b`);
    expect(ALL.filter((f) => word.test(code(f)))).toEqual(["pro/gate.ts"]);
    expect(ALL.filter((f) => /type: "set_pro"|\bpro: true\b/.test(code(f)))).toEqual(["pro/gate.ts"]);
  });

  it("no page file but the gate reads the switch or a company's Pro by itself", () => {
    /** Each ".pro" read in a file's code, with the word before it: "token.pro", "player.pro". */
    const reads = (src: string): string[] => [
      ...[...src.matchAll(/([\w$]+)[\])!]*\s*\??\.\s*pro\b/g)].map((m) => `${m[1]}.pro`),
      ...[...src.matchAll(/\[\s*["'`]pro["'`]\s*\]/g)].map(() => '["pro"]'),
      ...[...src.matchAll(/\{[^{}]*\bpro\b[^{}]*\}\s*=[^=>]/g)].map(() => "{ pro } ="),
    ];
    expect(reads("cfg.token.pro?.enabled; S.game.player?.pro; w.companies[0]!.pro; c['pro']; const { pro } = c;")).toEqual(["token.pro", "player.pro", "0.pro", '["pro"]', "{ pro } ="]);
    const found = ALL.filter((f) => f !== "pro/gate.ts").flatMap((f) => reads(code(f)).map((r) => `${f}: ${r}`));
    expect(found.sort()).toEqual([
      "server/saying.ts: a.pro", // a fee order's own mark, to name the order
      "state.ts: a.pro", // the same
      "ui/TopBar.tsx: o.pro", // whether the menu is given Pro's row
      "wiki/coverage.ts: token.pro", // the name of a config key in the wiki's list
    ]);
  });

  it("only Pro's own files and the listed hosts import the gate or Pro's screens", () => {
    expect(ALL.filter((f) => !proOwn(f) && readsPro(f).length > 0).sort()).toEqual([...HOSTS].sort());
  });

  it("no file of what must stay free reads the gate, but for the screens a part of Pro may stand on", () => {
    for (const r of NEVER) {
      for (const f of [...r.files, ...r.hosts]) expect(f.endsWith("/") ? ALL.some((g) => g.startsWith(f)) : ALL.includes(f), f).toBe(true);
      const hosts = new Set(NEVER.flatMap((y) => y.hosts));
      for (const f of ALL.filter((g) => inList(g, r.files) && !hosts.has(g))) expect(readsPro(f), `${r.what}: ${f}`).toEqual([]);
    }
    // The record of what a screen without Pro shows (the recorder) is no gate: it runs the same for every company.
    expect(readsPro("pro/recorder.ts")).toEqual([]);
  });

  it("nothing of Pro calls creditScore, which writes the engine's own cache", () => {
    const own = ALL.filter(proOwn);
    expect(own.length).toBeGreaterThan(5);
    for (const f of own) expect(code(f), f).not.toMatch(/\bcreditScore\b/);
  });
});

describe("what stays free reads the same with Pro, without it and with it off", () => {
  let x: FeesWorld;
  const was = { game: S.game, tab: S.tab };
  beforeAll(() => {
    browserBits();
    x = proWorld(6_363);
    x.c.firstHandBidDay = 0;
    x.c.delivered = 1;
    sameCashDays(x);
  }, 240_000);
  afterAll(() => {
    putAway();
    Object.assign(S, was);
  });
  for (const r of NEVER) {
    it(r.what, async () => {
      for (const name of r.drawn) {
        expect(SCREENS[name], name).toBeTruthy();
        const say = async (on: boolean, s: "paid" | "lapsed") => {
          setSwitch(x.w, on);
          stand(x, s);
          return (await drawScreen(name, { strip: true })).text;
        };
        await say(false, "lapsed"); // what a screen says on its first visit alone
        const off = await say(false, "lapsed");
        expect(off.length, name).toBeGreaterThan(20);
        expect(await say(true, "paid"), `${name}, with Pro`).toBe(off);
        expect(await say(true, "lapsed"), `${name}, Pro lapsed`).toBe(off);
      }
    });
  }
});

describe("the board's and the table's own lines with a round behind them", () => {
  const was = { game: S.game, tab: S.tab };
  afterAll(() => {
    S.result = null;
    putAway();
    Object.assign(S, was);
  });
  it("who beat you last round, the dispatcher's round line, and where a load leaves you read the same with Pro on, ended, switched off by hand, and where Pro isn't shown", async () => {
    browserBits();
    const x = pastWorld(7_449, 20);
    S.game = x.g as never;
    sameCashDays(x);
    // The window after a round the dispatcher bid in, with a truck still to book.
    const idle = (): boolean => x.w.trucksByCompany.get(x.c.id)!.some((t) => t.status === "idle" && t.driverId);
    for (let hour = 0; hour < 24 * 60 && !(lastRound(x.w, x.c) && idle()); hour++) x.g.stepHour();
    const r = lastRound(x.w, x.c)!;
    const rival = x.w.companies.find((c) => c.id !== x.c.id && c.name)!;
    S.result = { won: false, from: "Dallas", to: "Memphis", rate: 2.5, winning: 2.41, be: 1.9, total: 0, seen: false, winnerId: rival.id, loadId: 1 } as never;
    const states = [["paid", true], ["trial", true], ["handOn", true], ["lapsed", true], ["handOff", true], ["never", true], ["lapsed", false]] as const;
    for (const width of [1280, 375])
      for (const [what, screen, table, none] of [["board", "loads", false, false], ["board, no truck", "loads", false, true], ["table", "loads", true, false], ["truck", "fleet", false, false], ["rates", "rates", false, false]] as const) {
        if (table && width === 375) continue;
        const say = (strip: boolean) => {
          const f = () => drawScreen(screen, { width, table, strip });
          return none ? noTrucks(x, f) : f();
        };
        setSwitch(x.w, false);
        stand(x, "never");
        await say(false);
        const plain = await say(false);
        if (what.startsWith("board")) expect(plain.text, what).toContain(rival.name);
        if (what === "board" || what === "table") expect(plain.html, what).toMatch(/haulmark|leavescold/);
        // The Truck screen's log is shorter without Pro, as it was before; its round line is the same.
        const held = (html: string): string => (what === "truck" ? /class="small displast">(.*?)<\/(?:div|p|button)>/.exec(html)![1]! : html);
        if (what === "truck") expect(held(plain.html).replace(/<[^>]*>/g, "").replace(/\s+/g, "")).toContain(roundLine(x.w, r, false).replace(/\s+/g, ""));
        for (const [s, on] of states) {
          setSwitch(x.w, on);
          stand(x, s);
          expect(held((await say(true)).html), `${what}, ${width} px, ${s}, ${on}`).toBe(held(plain.html));
        }
      }
  }, 600_000);
});

describe("Intel's own lines with a record behind them", () => {
  const was = { game: S.game, tab: S.tab, intel: S.intel };
  afterAll(() => {
    putAway();
    Object.assign(S, was);
  });
  it("the three rivals, the week's race, a carrier's page with its public figures, and Staff read the same with Pro on, ended, switched off by hand, and where Pro isn't shown", async () => {
    browserBits();
    const x = pastWorld(7_449, 20);
    S.game = x.g as never;
    const theirs = x.w.companies.find((c) => c.role === "carrier" && !c.human)!;
    const states = [["paid", true], ["trial", true], ["handOn", true], ["lapsed", true], ["handOff", true], ["never", true], ["lapsed", false]] as const;
    for (const width of [1280, 375])
      for (const [screen, card] of [["intel", null], ["intel", theirs.id], ["staff", null], ["ranks", null]] as const) {
        // A rival's stamp lands for a moment of the real clock when it is first seen: waiting, landing or landed, it is the same stamp.
        const say = async (strip: boolean) => {
          S.intel = { ...was.intel, card, back: null };
          const { html, text } = await drawScreen(screen, { width, strip });
          return { text, html: html.replace(/( ink-\w+) (?:waiting|landing) /g, "$1 landed ") };
        };
        setSwitch(x.w, false);
        stand(x, "never");
        await say(false);
        const plain = await say(false);
        if (card !== null) expect(plain.text).toContain(theirs.name);
        for (const [s, on] of states) {
          setSwitch(x.w, on);
          stand(x, s);
          expect((await say(true)).html, `${screen} ${card}, ${width} px, ${s}, ${on}`).toBe(plain.html);
        }
      }
  }, 600_000);
});

describe("More's own lines under its two doors of Pro's", () => {
  const was = { game: S.game, tab: S.tab };
  afterAll(() => {
    putAway();
    Object.assign(S, was);
  });
  it("read the same with Pro on, ended, switched off by hand, never had, and where Pro isn't shown", async () => {
    browserBits();
    const x = pastWorld(7_449, 20);
    S.game = x.g as never;
    for (const width of [1280, 375]) {
      setSwitch(x.w, false);
      stand(x, "never");
      await drawScreen("more", { width, strip: true });
      const plain = await drawScreen("more", { width, strip: true });
      for (const [s, on] of [["paid", true], ["trial", true], ["handOn", true], ["lapsed", true], ["handOff", true], ["never", true], ["lapsed", false]] as const) {
        setSwitch(x.w, on);
        stand(x, s);
        expect((await drawScreen("more", { width, strip: true })).html, `${width} px, ${s}, ${on}`).toBe(plain.html);
        const all2 = (await drawScreen("more", { width })).html;
        const has = proNow(x.w, x.c);
        expect([all2.includes("pro.reportDoor"), all2.includes(PRO.lockedReport)], s).toEqual([on && has, on && !has]);
      }
    }
  }, 240_000);
});

describe("drawing the Pro page and the screens shorter without it changes no world", () => {
  const savedGame = S.game;
  afterAll(() => {
    putAway();
    S.game = savedGame;
  });
  /** The world as determinism.ts digests it, with the day's metrics and the draws to come and the record Pro reads, and its whole copy's own hash. */
  const digest = async (w: World): Promise<string> => {
    const books = w.companies.map((c: Company) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating, c.pro]);
    const body = JSON.stringify({ t: w.t, next: w.nextLoadId, supply: w.ledger.supply(), books, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, rng: w.rng, record: [...recorderOf(w)!.own] });
    return `${createHash("sha256").update(body).digest("hex").slice(0, 16)} ${await checkpointHash(encodeWorld(w, cutExtras(w)))}`;
  };
  /** Hours with Pro (the included week), then hours after it was switched off by hand, in both copies alike. */
  const ON = 24 * 3;
  const play = async (draws: boolean): Promise<{ days: string[]; drawn: number; asked: number; ended: number }> => {
    const g = await TestGame.create(undefined, undefined, 20_021, PRO_ON);
    const w = g.w;
    const c = g.join("Twice Drawn Freight", "fleet", "DAL")!;
    c.firstHandBidDay = 0;
    w.ledger.post(w.t, "faucet:test", companyAccount(c.id), 100_000, "test");
    expect(g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS })).toEqual({ ok: true });
    g.onEvent((e) => hearRecords(w, e));
    S.game = g as never;
    let drawn = 0;
    let asked = 0;
    let ended = 0;
    // The page itself and its question, and then the parts of the other screens that Pro narrows, without the screens around
    // them: Julia's caption and Money's next-truck card ask the engine for the company's credit score, with Pro or not, and
    // the engine keeps that score with the round.
    const look = (): Promise<void> =>
      withMiniDom(async (root) => {
        paperCanvas();
        (document as unknown as { body: MiniEl }).body = root;
        S.tab = "more";
        openPro();
        expect(proPageOpen()).toBe(true);
        const active = proNow(w, c);
        if (!active) ended++;
        draw(root, h("div", null, h(ProPage, null), h(ConfirmSheet, null)));
        await settle();
        expect(root.textContent).toContain(PRO.lead);
        drawn++;
        // A press on a shut button asks nothing; once the week is over it would.
        const pay = all(root).find((e) => e.getAttribute("data-help") === "pro.pay")!;
        press(pay);
        if (S.confirm) asked++;
        S.confirm = null;
        putAway();
        S.tab = "money";
        const bal = w.ledger.balance(companyAccount(c.id));
        for (let twice = 0; twice < 2; twice++) {
          draw(root, h("div", null, h(TrialLast, null), h(MonthReports, { part: "top" }), h(CashKept, { v: cashKept(w, c)!, bal }), h(MonthReports, { part: "past" }), h(DispatcherDid, { c })));
          await settle();
        }
        const keys = all(root).map((e) => e.getAttribute("data-help"));
        expect(all(root).some((e) => e.localName === "polyline")).toBe(true);
        expect(root.textContent).toContain(PENDING.didTitle);
        if (active) expect(keys).not.toContain("pro.see");
      });
    const days: string[] = [];
    for (let hour = 1; hour <= 24 * 5; hour++) {
      if (hour === ON + 1) expect(g.act({ type: "set_pro", on: false })).toEqual({ ok: true });
      g.stepHour();
      if (draws) await look();
      if (hour % 24 === 0) days.push(await digest(w));
    }
    return { days, drawn, asked, ended };
  };

  it("two copies of one world played five days, one drawing the Pro page, the months, the dispatcher's log and the cash line every game hour, with Pro active for three days and ended for two, have the same digest at every day's end", async () => {
    browserBits();
    const alone = await play(false);
    const drawn = await play(true);
    console.log("digests", JSON.stringify({ alone: alone.days, drawn: drawn.days, times: drawn.drawn }));
    expect(new Set(alone.days).size).toBe(5);
    expect(drawn.days).toEqual(alone.days);
    // Asked only once Pro had ended: a press on a shut button asks nothing.
    expect([drawn.drawn, drawn.ended, drawn.asked]).toEqual([24 * 5, 24 * 2, 24 * 2]);
  }, 600_000);

  it("two copies of a world with a hundred days behind it, over an included week's last day and the day after, one drawing the card, the months with their row, the cash line with its row, the log's open fold and its pick of a truck every hour, have the same digest at every day's end", async () => {
    browserBits();
    const run = async (draws: boolean) => {
      const x = pastWorld(7_441);
      const { g, w, c } = x;
      S.game = g as never;
      c.pro = { paidThrough: (Math.floor(w.t / 1440) + 1) * 1440, kind: "trial", asleep: [] };
      const days: string[] = [await digest(w)];
      const seen = { active: 0, ended: 0 };
      const hours = async (root: MiniEl | null) => {
        for (let hour = 0; hour < 42; hour++) {
          if (root) {
            const part = () => h("div", null, h(TrialLast, null), h(MonthReports, { part: "top" }), h(CashKept, { v: cashKept(w, c)!, bal: w.ledger.balance(companyAccount(c.id)) }), h(MonthReports, { part: "past" }), h(DispatcherDid, { c }));
            const again = async () => (draw(root, part()), await settle());
            await again();
            await again();
            const key = (k: string) => all(root).filter((e) => e.getAttribute("data-help") === k);
            const cls = (k: string) => all(root).filter((e) => (e.getAttribute("class") ?? "").split(" ").includes(k));
            const id = (k: string) => all(root).filter((e) => e.getAttribute("id") === k).length;
            expect(closedMonths(w, c).length).toBeGreaterThanOrEqual(3);
            if (proNow(w, c)) {
              // Every month, the whole cash line, the card, and the log: one truck's lines, then all of them, its fold open.
              expect([cls("monthcard").length, id("pro-row-months"), id("pro-row-cash"), id("pro-row-did"), id("pro-row-last")]).toEqual([closedMonths(w, c).length, 0, 0, 0, 1]);
              const pick = key("pro.didTruck")[0]!;
              for (const o of all(pick).filter((e) => e.localName === "option").reverse()) {
                (pick as unknown as { value: string }).value = o.getAttribute("value") ?? "";
                press(pick, "change");
                await settle();
                for (const d of cls("didearlier")) {
                  d.open = true;
                  press(d, "toggle");
                }
                await settle();
              }
              expect(cls("dispatcherdid").flatMap((d) => all(d)).filter((e) => e.localName === "p").length).toBe(didLog(w, c).length);
              seen.active++;
            } else {
              expect([cls("monthcard").length, id("pro-row-months"), id("pro-row-cash"), id("pro-row-did"), id("pro-row-last")]).toEqual([1, 1, 1, 1, 0]);
              seen.ended++;
            }
          }
          g.stepHour();
          if (w.t % 1440 === 0) days.push(await digest(w));
        }
      };
      if (draws)
        await withMiniDom(async (root) => {
          paperCanvas();
          (document as unknown as { body: MiniEl }).body = root;
          S.tab = "money";
          await hours(root);
        });
      else await hours(null);
      return { days, seen };
    };
    localStorage.removeItem("lanes.prolast.v1");
    const alone = await run(false);
    const drawn = await run(true);
    expect(new Set(alone.days).size).toBe(3);
    expect(drawn.days).toEqual(alone.days);
    expect(drawn.seen).toEqual({ active: 18, ended: 24 });
  }, 600_000);

  it("two copies of a world with forty days behind it, one drawing Rates' fold and the bids' fold open every hour, a city, a trailer, a span and a page changed each time, have the same digest at every day's end", async () => {
    browserBits();
    const run = async (draws: boolean) => {
      const x = pastWorld(7_441, 40);
      const { g, w } = x;
      S.game = g as never;
      stand(x, "paid");
      S.selHub = null;
      const days: string[] = [await digest(w)];
      let opened = 0;
      const hours = async (root: MiniEl | null) => {
        for (let hour = 0; hour < 60; hour++) {
          if (root) {
            const eq = (["van", "reefer", "flatbed"] as const)[hour % 3]!;
            // No lane of this world has a day with enough loads taken: a row by hand in the page's record, which is no part of the world.
            const r = recorderOf(w)!;
            if (!r.r1Lanes.length) r.r1Lanes.push({ day: Math.floor(w.t / 1440) - 1, v: [0, 1, 2].flatMap((q) => [1, 2, q, 5, 200]) });
            const part = () => h("div", null, h(MarketsPro, { eq, lanes: [{ o: 1, d: 2, n: 1, sum: 2 }], ratio: (y: number) => y.toFixed(2) }), h(BidsPro, null));
            const again = async () => (draw(root, part()), await settle());
            await again();
            for (const d of all(root).filter((e) => e.localName === "details")) {
              if (d.open) continue;
              d.open = true;
              press(d, "toggle");
            }
            await settle();
            const key = (k: string) => all(root).filter((e) => e.getAttribute("data-help") === k);
            const pick = key("pro.city")[0]!;
            (pick as unknown as { value: string }).value = String(hour % 20);
            press(pick, "change");
            await again();
            press(key("pro.span")[hour % 3]!);
            press((key("pro.older")[0] ?? key("pro.newer")[0])!);
            await again();
            expect(root.textContent).toContain(PRO.winHead);
            expect(root.textContent).toContain(PRO.lanesHead);
            opened++;
          }
          g.stepHour();
          if (w.t % 1440 === 0) days.push(await digest(w));
        }
      };
      if (draws)
        await withMiniDom(async (root) => {
          paperCanvas();
          (document as unknown as { body: MiniEl }).body = root;
          S.tab = "rates";
          await hours(root);
        });
      else await hours(null);
      S.selHub = null;
      return { days, opened };
    };
    const alone = await run(false);
    const drawn = await run(true);
    expect(new Set(alone.days).size).toBeGreaterThanOrEqual(3);
    expect(drawn.days).toEqual(alone.days);
    expect(drawn.opened).toBe(60);
  }, 600_000);

  it("two copies of a world with forty days behind it, one drawing Staff's fold, Intel's and another carrier's open every hour, a span and a view changed each time, have the same digest at every day's end", async () => {
    browserBits();
    const run = async (draws: boolean) => {
      const x = pastWorld(7_441, 40);
      const { g, w, c } = x;
      S.game = g as never;
      stand(x, "paid");
      const rival = w.companies.find((q) => q.role === "carrier" && !q.human)!;
      const days: string[] = [await digest(w)];
      let opened = 0;
      const hours = async (root: MiniEl | null) => {
        for (let hour = 0; hour < 60; hour++) {
          if (root) {
            const again = async () => (draw(root, h("div", null, h(HaulsPro, null), h(PayersPro, null), h(RivalPro, { c: rival }))), await settle());
            await again();
            for (const d of all(root).filter((e) => e.localName === "details")) {
              if (d.open) continue;
              d.open = true;
              press(d, "toggle");
            }
            await settle();
            const key = (k: string) => all(root).filter((e) => e.getAttribute("data-help") === k);
            press(key("pro.by")[hour % 3]!);
            await settle();
            press(key("pro.days")[hour % 3]!);
            press(key("pro.days")[3 + (hour % 3)]!);
            await again();
            for (const t of [PRO.allLoads, PRO.allTrucks].filter((_, i) => (hour % 3 === 2) === (i === 0))) expect(root.textContent).toContain(t);
            expect(root.textContent).toContain(PRO.shippers);
            expect(root.textContent).toContain(rival.name);
            opened++;
          }
          g.stepHour();
          if (w.t % 1440 === 0) days.push(await digest(w));
        }
      };
      if (draws)
        await withMiniDom(async (root) => {
          paperCanvas();
          (document as unknown as { body: MiniEl }).body = root;
          S.tab = "staff";
          await hours(root);
        });
      else await hours(null);
      expect(c.delivered).toBeGreaterThan(10);
      return { days, opened };
    };
    const alone = await run(false);
    const drawn = await run(true);
    expect(new Set(alone.days).size).toBeGreaterThanOrEqual(3);
    expect(drawn.days).toEqual(alone.days);
    expect(drawn.opened).toBe(60);
  }, 600_000);

  it("two copies of a world with forty days behind it, one drawing Finance's fold and the Dealer's open every hour, each company in view in turn, a search set and a span changed each time, have the same digest at every day's end", async () => {
    browserBits();
    const run = async (draws: boolean) => {
      const x = pastWorld(7_441, 40);
      const { g, w } = x;
      S.game = g as never;
      stand(x, "paid");
      const view = g as unknown as { inView: string };
      const days: string[] = [await digest(w)];
      let opened = 0;
      const hours = async (root: MiniEl | null) => {
        for (let hour = 0; hour < 60; hour++) {
          if (root) {
            view.inView = hour % 2 ? "brokerage" : "carrier";
            draw(root, null);
            draw(root, h("div", null, h(AheadPro, { above: true }), h(LotPro, null)));
            await settle();
            for (const d of all(root).filter((e) => e.localName === "details")) {
              d.open = true;
              press(d, "toggle");
            }
            await settle();
            const key = (k: string) => all(root).filter((e) => e.getAttribute("data-help") === k);
            const price = key("pro.lotPick")[2]! as MiniEl & { value: string };
            price.value = String(20_000 + 1_000 * hour);
            press(price, "input");
            press(key("pro.days")[hour % 3]!);
            await settle();
            for (const t of [PRO.aheadListHead, PRO.lotGoneHead, PRO.lotClear]) expect(root.textContent).toContain(t);
            opened++;
          }
          view.inView = "carrier";
          g.stepHour();
          if (w.t % 1440 === 0) days.push(await digest(w));
        }
      };
      if (draws)
        await withMiniDom(async (root) => {
          paperCanvas();
          (document as unknown as { body: MiniEl }).body = root;
          S.tab = "finance";
          await hours(root);
        });
      else await hours(null);
      return { days, opened };
    };
    const alone = await run(false);
    const drawn = await run(true);
    expect(new Set(alone.days).size).toBeGreaterThanOrEqual(3);
    expect(drawn.days).toEqual(alone.days);
    expect(drawn.opened).toBe(60);
  }, 600_000);

  it("two copies of a world with forty days behind it, one opening Julia's letter from More every hour, newest and older, each company in view in turn, have the same digest at every day's end", async () => {
    browserBits();
    const run = async (draws: boolean) => {
      const x = pastWorld(7_441, 40);
      const { g, w } = x;
      S.game = g as never;
      stand(x, "paid");
      const view = g as unknown as { inView: string };
      const days: string[] = [await digest(w)];
      let opened = 0;
      const hours = async (root: MiniEl | null) => {
        for (let hour = 0; hour < 60; hour++) {
          if (root) {
            view.inView = hour % 3 === 2 ? "brokerage" : "carrier";
            S.tab = "more";
            openReport();
            expect(reportOpen()).toBe(true);
            draw(root, null);
            draw(root, h("div", null, h(ReportDoor, null), h(ReportPage, null)));
            await settle();
            const older = all(root).filter((e) => e.localName === "details");
            expect(older.length).toBeGreaterThan(5);
            const d = older[hour % older.length]!;
            d.open = true;
            press(d, "toggle");
            await settle();
            for (const t of [PRO.reportMoney, PRO.reportDue(7), PRO.reportOldNote, PRO.reportNext]) expect(root.textContent).toContain(t);
            opened++;
          }
          view.inView = "carrier";
          g.stepHour();
          if (w.t % 1440 === 0) days.push(await digest(w));
        }
      };
      if (draws)
        await withMiniDom(async (root) => {
          paperCanvas();
          (document as unknown as { body: MiniEl }).body = root;
          await hours(root);
        });
      else await hours(null);
      return { days, opened };
    };
    const alone = await run(false);
    const drawn = await run(true);
    expect(new Set(alone.days).size).toBeGreaterThanOrEqual(3);
    expect(drawn.days).toEqual(alone.days);
    expect(drawn.opened).toBe(60);
  }, 600_000);

  it("the page with Pro lapsed, its question opened, drawn and put away, leaves the world's copy as it was", async () => {
    const x = proWorld(6_565);
    x.c.firstHandBidDay = 0;
    stand(x, "lapsed");
    x.w.ledger.post(x.w.t, "faucet:test", companyAccount(x.c.id), 20_000, "test");
    const hash = (): Promise<string> => checkpointHash(encodeWorld(x.w, cutExtras(x.w)));
    const before = await hash();
    await withMiniDom(async (root) => {
      paperCanvas();
      (document as unknown as { body: MiniEl }).body = root;
      S.tab = "money";
      const show = async () => (draw(root, h("div", null, h(ProPage, null), h(ConfirmSheet, null))), await settle());
      const key = (k: string) => all(root).find((e) => e.getAttribute("data-help") === k)!;
      await show();
      press(key("pro.pay"));
      await show();
      expect(root.textContent).toContain(PRO.askRisk);
      expect(await hash()).toBe(before);
      press(key("confirm.cancel"));
      await show();
      expect(S.confirm).toBeNull();
    });
    expect(await hash()).toBe(before);
  }, 240_000);
});

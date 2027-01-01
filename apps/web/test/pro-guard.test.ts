import "./seed.js";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { h } from "preact";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as engine from "@lanes/engine";
import { checkpointHash, companyAccount, encodeWorld, type Company, type World } from "@lanes/engine";
import { cutExtras } from "../src/cuts.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { hearRecords } from "../src/hear.js";
import { proNow } from "../src/pro/gate.js";
import { S } from "../src/state.js";
import { ConfirmSheet } from "../src/ui/Confirm.js";
import { ProPage } from "../src/ui/pro/ProPage.js";
import { openPro, proPageOpen } from "../src/ui/pro/route.js";
import { PRO } from "../src/copy-pro.js";
import { browserBits, drawScreen, PRO_ON, proWorld, putAway, SCREENS, setSwitch, stand, type FeesWorld } from "./pro-world.js";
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

/** The screens that carry something of Pro today: the panel that draws the Pro page, and its two doors. A round that puts a part of Pro on a screen adds it. */
const HOSTS = ["ui/Rack.tsx", "ui/TopBar.tsx", "ui/More.tsx"];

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
    hosts: ["ui/panels/Money.tsx", "ui/panels/Finance.tsx"],
    drawn: ["confirm", "money", "finance", "market"],
  },
  { what: "the economy's public figures", files: ["ui/panels/Economy.tsx", "ui/EconomyReport.tsx", "econreport.ts", "news.ts"], hosts: ["ui/panels/Intel.tsx"], drawn: ["economy", "intel"] },
  { what: "the three rivals and the week's race", files: ["rivals.ts", "copy-rivals.ts", "ranks.ts"], hosts: ["ui/panels/Intel.tsx", "ui/panels/Ranks.tsx"], drawn: ["intel", "ranks"] },
  { what: "who beat you last round", files: ["roundresult.ts", "bidresults.ts", "ui/RoundLine.tsx", "copy-round.ts", "board.ts", "ui/panels/Board.tsx"], hosts: [], drawn: ["loads"] },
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

describe("drawing the Pro page changes no world", () => {
  const savedGame = S.game;
  afterAll(() => {
    putAway();
    S.game = savedGame;
  });
  /** The world as determinism.ts digests it, with the day's metrics and the draws to come, and its whole copy's own hash. */
  const digest = async (w: World): Promise<string> => {
    const books = w.companies.map((c: Company) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating, c.pro]);
    const body = JSON.stringify({ t: w.t, next: w.nextLoadId, supply: w.ledger.supply(), books, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, rng: w.rng });
    return `${createHash("sha256").update(body).digest("hex").slice(0, 16)} ${await checkpointHash(encodeWorld(w, cutExtras(w)))}`;
  };
  const play = async (draws: boolean): Promise<{ days: string[]; drawn: number; asked: number }> => {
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
    // The page itself and its question: the panel's frame around it holds Julia's caption, which asks the engine for the
    // company's credit score on every screen, and the engine keeps that score with the round.
    const look = (): Promise<void> =>
      withMiniDom(async (root) => {
        paperCanvas();
        (document as unknown as { body: MiniEl }).body = root;
        S.tab = "more";
        openPro();
        expect(proPageOpen() && proNow(w, c)).toBe(true);
        draw(root, h("div", null, h(ProPage, null), h(ConfirmSheet, null)));
        await settle();
        expect(root.textContent).toContain(PRO.lead);
        drawn++;
        // A press on a shut button asks nothing; once the week is over it would.
        const pay = all(root).find((e) => e.getAttribute("data-help") === "pro.pay")!;
        press(pay);
        if (S.confirm) asked++;
        S.confirm = null;
      });
    const days: string[] = [];
    for (let hour = 1; hour <= 24 * 5; hour++) {
      g.stepHour();
      if (draws) await look();
      if (hour % 24 === 0) days.push(await digest(w));
    }
    return { days, drawn, asked };
  };

  it("two copies of one world played five days, one drawing the Pro page every game hour with Pro active, have the same digest at every day's end", async () => {
    browserBits();
    const alone = await play(false);
    const drawn = await play(true);
    console.log("digests", JSON.stringify({ alone: alone.days, drawn: drawn.days, times: drawn.drawn }));
    expect(new Set(alone.days).size).toBe(5);
    expect(drawn.days).toEqual(alone.days);
    expect([drawn.drawn, drawn.asked]).toEqual([24 * 5, 0]);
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

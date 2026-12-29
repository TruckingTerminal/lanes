import "./seed.js";
import { h } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import {
  allowanceFd,
  brokerLicensed,
  budgetFd,
  createTruck,
  dailyStaking,
  formCompany,
  leverSplit,
  stakeFd,
  subsidyFd,
  allowancePerMile,
  allowanceRate,
  applyAction,
  bidAuction,
  bridgeDelayDays,
  cancelWithdrawal,
  companyAccount,
  dayOf,
  feeAuthority,
  feeFdFor,
  feeWeekBill,
  FEES_HELD,
  fdPriceUsd,
  launchTaxRate,
  launchToken,
  lockedFd,
  payFee,
  quoteSale,
  revoke,
  sellableFd,
  sellFd,
  sellLimitShare,
  tokenLive,
  workingCapital,
  type Company,
  type World,
} from "@lanes/engine";
import { ARRIVAL } from "../src/copy.js";
import { fd } from "../src/format.js";
import { usdCents } from "../src/copy-sale.js";
import { GAME_CONFIG, newWorld, RULESET, TestGame } from "../src/game.js";
import { COURSES, lessonById } from "../src/school/catalog.js";
import { barPercents } from "../src/school/Picture.js";
import { fig, unfoldIn, type Ctx, type Lesson, type Opener, type Picture, type Words } from "../src/school/kit.js";
import { leaveLesson, running, type Running } from "../src/school/run.js";
import { LessonCard } from "../src/school/LessonCard.js";
import { School } from "../src/school/School.js";
import { SCHOOL } from "../src/school/words.js";
import { S } from "../src/state.js";
import { Nav, RackBody } from "../src/ui/Rack.js";
import { walkSteps } from "../src/walkthrough.js";
import { storage } from "./fees-a-world.js";
import { GAME_RUN } from "./gamerun.js";
import { all, draw, settle, withMiniDom, MiniEl } from "./minidom.js";

/**
 * The School's token course (school/lessons/token) and the places a new player first reads that FD is the game's crypto
 * token: each figure a lesson gives is held to the engine or the config, and every step is read and drawn in worlds with
 * the token launched and not, and with the company fees and the allowance on and off.
 */

// The icons paint on a canvas and a field is told by its class: a small stand-in for each (as school-kit.test.ts).
const ctx2d: unknown = new Proxy(
  {},
  {
    get: (_t, k) =>
      k === "measureText" ? () => ({ width: 0 }) : k === "getImageData" || k === "createImageData" ? () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }) : typeof k === "string" && /^create.*(Gradient|Pattern)$/.test(k) ? () => ({ addColorStop: () => undefined }) : () => undefined,
    set: () => true,
  },
);
const proto = MiniEl.prototype as unknown as Record<string, unknown>;
proto.getContext = () => ctx2d;
proto.toDataURL ??= () => "data:,";
const glob = globalThis as Record<string, unknown>;
for (const k of ["HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement"]) glob[k] ??= class {};
glob.addEventListener ??= () => undefined;
glob.removeEventListener ??= () => undefined;

const IDS = ["what-fd-is", "where-fd-comes-from", "miles-and-the-airdrop", "launch-day", "selling-fd", "fees-and-burned-fd"];
const FEES = "token.fees.enabled";
const ALLOW = "token.exchange.allowance.enabled";
const set = (fees: boolean, allow: boolean): EconomyConfig => applyLevers(GAME_RUN, { [FEES]: fees, [ALLOW]: allow });
const CASES: [string, EconomyConfig][] = [
  ["the page's config", GAME_CONFIG],
  ["fees on, allowance on", set(true, true)],
  ["fees on, allowance off", set(true, false)],
  ["fees off, allowance on", set(false, true)],
  ["fees off, allowance off", set(false, false)],
];
const T = GAME_CONFIG.token;

const get = (id: string): Lesson => lessonById(id)!;
const said = (v: Words, x: Ctx): string => (typeof v === "string" ? v : v(x));
const none = (cfg: EconomyConfig): Ctx => ({ cfg, w: null, c: null, live: false });
const pic = (p: Picture | undefined, x: Ctx): string => {
  const num = (v: number | ((x: Ctx) => number)): number => (typeof v === "number" ? v : v(x));
  if (p?.kind === "worked") return [...p.rows, ...(p.total ? [p.total] : [])].map((r) => `${said(r.label, x)}: ${said(r.value, x)}`).join(" | ");
  if (p?.kind === "timeline") return p.marks.map((m) => `${said(m.label, x)} @${num(m.at)}`).join(" | ");
  if (p?.kind === "bar") return p.parts.map((r) => `${said(r.label, x)}: ${num(r.value)}`).join(" | ");
  if (p?.kind === "bars") return p.rows.map((r) => `${said(r.label, x)}: ${num(r.value)}`).join(" | ");
  if (p?.kind === "flow") return p.boxes.map((b) => said(b, x)).join(" > ");
  return "";
};
/** A step's words, its picture's and its answers' too. */
const step = (id: string, n: number, x: Ctx): string => {
  const s = get(id).steps[n - 1]!;
  if (s.kind === "check") return [said(s.ask, x), ...s.answers.flatMap((a) => [said(a.text, x), said(a.reply, x)])].join(" | ");
  return `${said(s.say, x)} ${s.kind === "say" ? pic(s.picture, x) : ""}`.trim();
};
const notHere = (id: string, n: number, x: Ctx): string => {
  const s = get(id).steps[n - 1]!;
  if (s.kind !== "show") throw new Error(`${id} step ${n} shows a place`);
  return said(s.notHere, x);
};
/** Every line a lesson can say, one by one, each held to the words of a step. */
const lines = (l: Lesson, x: Ctx): string[] =>
  l.steps.flatMap((s) => {
    if (s.kind === "check") return [said(s.ask, x), ...s.answers.flatMap((a) => [said(a.text, x), said(a.reply, x)])];
    if (s.kind === "show") return [said(s.say, x), said(s.notHere, x)];
    if (s.kind === "do") return [said(s.say, x), said(s.doneSay, x), said(s.showMe.say, x), said(s.showMe.notHere, x)];
    return [said(s.say, x)];
  });
const lessonText = (id: string, x: Ctx): string => lines(get(id), x).join(" ");

interface Made {
  w: World;
  c: Company;
  x: Ctx;
}
/** A world on `cfg` with a company of one truck past its first load (its first day over), the token launched when asked. */
function made(cfg: EconomyConfig, launch = false, fd = 0): Made {
  const seed = 5_501;
  const w = newWorld(seed, cfg, "test");
  const make = TestGame as unknown as new (log: unknown, w: World) => TestGame;
  const g = Reflect.construct(make, [{ v: 1, ruleset: RULESET, seed, name: "", start: "oo", hub: "", t: w.t, acts: [] }, w]) as TestGame;
  for (let i = 0; i < 6; i++) g.stepHour();
  const c = g.join("Mesa Lantern Freight", "oo", cfg.freight.openMap.enabled ? cfg.freight.openMap.start[0]! : "LAX")!;
  for (let i = 0; i < 24; i++) g.stepHour();
  storage();
  S.game = g as never;
  c.firstHandBidDay = 0;
  if (fd > 0) w.ledger.post(w.t, "faucet:test", companyAccount(c.id), fd, "test");
  if (launch) launchToken(w);
  return { w, c, x: { cfg, w, c, live: false } };
}
/** The same worlds kept, for the tests that only read them: the game on screen is the one asked for. */
const kept = new Map<string, Made & { g: typeof S.game }>();
function read(cfg: EconomyConfig, launch: boolean): Made & { g: typeof S.game } {
  const k = `${CASES.findIndex((x) => x[1] === cfg)}:${launch}`;
  let m = kept.get(k);
  if (!m) {
    const n = made(cfg, launch);
    kept.set(k, (m = { ...n, g: S.game }));
  }
  S.game = m.g;
  return m;
}
const saved = { game: S.game, tab: S.tab };
afterEach(() => {
  if (running()) leaveLesson();
  Object.assign(S, saved);
});

describe("the course FD, the token", () => {
  it("stands second, right after Your first load, its six lessons in order, each ending on its one question", () => {
    expect(COURSES.slice(0, 2).map((c) => c.id)).toEqual(["basics", "token"]);
    expect(COURSES[1]!.title).toBe("FD, the token");
    expect(COURSES[1]!.lessons.map((l) => l.id)).toEqual(IDS);
    for (const l of COURSES[1]!.lessons) {
      expect(l.steps.filter((s) => s.kind === "check"), l.id).toHaveLength(1);
      expect(l.steps.at(-1)!.kind, l.id).toBe("check");
      // No step asks for a press: nothing in the course spends, bids, files or sells.
      expect(l.steps.some((s) => s.kind === "do"), l.id).toBe(false);
    }
  });

  it("each line keeps to sixty words, and to the course's own words, in every world", () => {
    const faults: string[] = [];
    for (const [name, cfg] of CASES) {
      const xs: [string, Ctx][] = [["no world", none(cfg)]];
      for (const launch of [false, true]) {
        const m = read(cfg, launch);
        xs.push([launch ? "launched" : "before the launch", m.x], [`${launch ? "launched" : "before the launch"}, shared world`, { ...m.x, live: true }]);
        const locked = { ...m.c, firstHandBidDay: null, delivered: 0 } as Company;
        xs.push(["Money locked", { ...m.x, c: locked }]);
      }
      for (const [state, x] of xs)
        for (const id of IDS)
          for (const s of lines(get(id), x)) {
            const at = `${id}, ${name}, ${state}: "${s}"`;
            if (s.split(/\s+/).filter(Boolean).length > 60) faults.push(`over sixty words: ${at}`);
            // No promise and no forecast, no other project's or company's name, and one term for one thing.
            if (/\b(invest\w*|returns?|passive|guarantee\w*|will rise|worth|earn money|income|bitcoin|ethereum|solana|coinbase|metamask|wound up|licence|whilst)\b/i.test(s)) faults.push(`a word to leave out: ${at}`);
            if (/[–—]/.test(s)) faults.push(`a long dash: ${at}`);
            if (/undefined|NaN|Infinity|\[object/.test(s)) faults.push(`a broken figure: ${at}`);
          }
    }
    expect(faults).toEqual([]);
  });

  it("the honest part stands once in the course: the market sets the price, down as well as up, to zero, and no promise", () => {
    for (const [, cfg] of CASES)
      for (const x of [none(cfg), read(cfg, true).x]) {
        const s = step("what-fd-is", 5, x);
        expect(s).toMatch(/set by its market/);
        expect(s).toContain("can go down as well as up, and it can go to zero");
        expect(s).toContain("is a promise about FD's price or about what you'll earn");
        for (const id of IDS.slice(1)) expect(lessonText(id, x), id).not.toMatch(/can go to zero/);
      }
  });

  it("every step draws, with its control on screen and without, in every world", async () => {
    for (const [, cfg] of CASES)
      for (const launch of [false, true]) {
        const { x } = read(cfg, launch);
        for (const id of IDS) {
          const l = get(id);
          for (let i = 0; i < l.steps.length; i++)
            for (const missing of [false, true])
              await withMiniDom((root: MiniEl) => {
                const r = { lesson: l, step: i, origin: { tab: "money" }, showMe: new Set(), answers: new Map(), started: null, opened: null } as unknown as Running;
                draw(root, h(LessonCard, { r, x, missing }));
                const st = l.steps[i]!;
                expect(root.textContent).toContain(st.kind === "show" ? said(missing ? st.notHere : st.say, x) : st.kind === "check" ? said(st.ask, x) : said((st as { say: Words }).say, x));
              });
        }
      }
  }, 60_000);
});

/** Whether a step's opener says yes in the world on screen, and one of its controls is then drawn, its folds open. */
async function rings(id: string, n: number, m: Made, g: unknown): Promise<boolean> {
  const st = get(id).steps[n - 1]!;
  if (st.kind !== "show") throw new Error(`${id} step ${n}`);
  S.game = g as never;
  const o = st.open as Opener;
  if (!o.open(m.x)) return false;
  let on = false;
  await withMiniDom(async (root) => {
    Object.assign(window, { setInterval, clearInterval });
    const page = () => draw(root, h("div", null, h(RackBody, null), h(Nav, null)));
    page();
    await settle();
    for (let i = 0; i < 3 && unfoldIn(o.unfold, all(root)); i++) {
      page();
      await settle();
    }
    const keys = [st.target].flat().map((k) => String(k).split("@")[0]);
    on = all(root).some((e) => keys.includes(e.getAttribute("data-help") ?? ""));
  });
  return on;
}

describe("the places the lessons show", () => {
  it("each stands where the step says it does, launched and not, with the fees and the allowance on and off", async () => {
    for (const [name, cfg] of CASES) {
      const pot = cfg.token.fees.enabled || cfg.token.exchange.allowance.enabled;
      for (const launch of [false, true]) {
        const m = read(cfg, launch);
        const g = m.g;
        const at = `${name}, ${launch ? "launched" : "before"}`;
        expect(await rings("what-fd-is", 2, m, g), at).toBe(true);
        expect(await rings("what-fd-is", 4, m, g), at).toBe(true);
        expect(await rings("miles-and-the-airdrop", 4, m, g), at).toBe(true);
        expect(await rings("miles-and-the-airdrop", 7, m, g), at).toBe(true);
        // The auction runs until the launch; the box to sell from stands from the launch on.
        expect(await rings("launch-day", 5, m, g), at).toBe(!launch);
        expect(await rings("selling-fd", 2, m, g), at).toBe(launch);
        expect(await rings("selling-fd", 7, m, g), at).toBe(pot);
        expect(await rings("fees-and-burned-fd", 2, m, g), at).toBe(cfg.token.fees.enabled);
      }
    }
  }, 60_000);

  it("with no company, or Money still locked, each step on Money says what opens it", () => {
    for (const [id, n] of [["what-fd-is", 2], ["what-fd-is", 4], ["miles-and-the-airdrop", 4], ["launch-day", 5], ["selling-fd", 2]] as const) {
      expect(notHere(id, n, none(GAME_CONFIG)), id).toMatch(/^You'll get Money along with your company\./);
      const m = made(GAME_CONFIG);
      m.c.firstHandBidDay = null;
      expect(notHere(id, n, m.x), id).toMatch(/^Money opens once you've booked or bid on your first load\./);
    }
    // A mechanism the world has off is never pointed at as if it were there.
    expect(notHere("selling-fd", 7, none(set(false, false)))).toContain("This world has no haulers' pot.");
    expect(notHere("fees-and-burned-fd", 2, none(set(false, false)))).toContain("this world doesn't have company fees");
    expect(notHere("launch-day", 5, none(applyLevers(GAME_CONFIG, { "token.launch.auction.enabled": false })))).toContain("this world doesn't have an opening auction");
  });
});

describe("where FD comes from", () => {
  it("the total, its parts at the start and what a payment does to them are the ledger's", () => {
    for (const [name, cfg] of CASES) {
      const { w } = read(cfg, false);
      const cap = w.ledger.minted();
      expect(step("where-fd-comes-from", 1, none(cfg)), name).toContain(`never be more than ${fig.fd(cap)} FD`);
      expect(cap).toBe(cfg.token.circular.capFd);
      const s = get("where-fd-comes-from").steps[0]!;
      if (s.kind !== "say" || s.picture?.kind !== "bar") throw new Error("the first step has its bar");
      const v = s.picture.parts.map((p) => (typeof p.value === "function" ? p.value(none(cfg)) : p.value));
      // The reserve as the ledger opens it; the exchange's and the airdrop's allocations; the rest.
      const k = cfg.token.circular;
      expect(v[0]).toBeCloseTo(k.shares.reserve + (k.teamToReserve ? (k.shares.dev ?? 0) : 0), 9);
      expect(v[1]).toBeCloseTo(k.shares.pool + k.shares.airdrop, 9);
      expect(v.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
      expect(barPercents(v).reduce((a, b) => a + b, 0)).toBe(100);
    }
  });

  it("the game's shippers pay out of the reserve, bills go back to it, and burned FD leaves the total for good", () => {
    const { w, c } = made(GAME_CONFIG);
    const L = w.ledger;
    const acct = companyAccount(c.id);
    const total = () => Math.round((L.supply() + L.reserve() + L.allocated() + L.held()) * 100) / 100;
    const r0 = L.reserve();
    const t0 = total();
    L.post(w.t, "faucet:npc_shipper", acct, 1_000, "freight:test");
    expect(L.reserve()).toBeCloseTo(r0 - 1_000, 2);
    for (const bill of ["sink:fuel", "sink:tolls", "sink:driver_wages", "sink:insurance"]) L.post(w.t, acct, bill, 100, "test");
    expect(L.reserve()).toBeCloseTo(r0 - 600, 2);
    expect(total()).toBeCloseTo(t0, 2);
    const b0 = L.burned();
    for (const burn of ["sink:trade_burn", "sink:exchange_fee", "sink:buyback"]) L.post(w.t, acct, burn, 100, "test");
    expect(L.burned() - b0).toBeCloseTo(300, 2);
    expect(total()).toBeCloseTo(t0 - 300, 2);
    const s = step("where-fd-comes-from", 4, none(GAME_CONFIG));
    expect(s).toContain(`Among other things, the game burns the ${fig.pct(T.settlementFee.share)} settlement fee on what a load pays, ${fig.pct(T.fees.burnShare)} of company fees paid in FD and the exchange's fee when FD is sold`);
    expect(step("where-fd-comes-from", 4, none(set(false, false)))).not.toContain("company fees");
  });
});

describe("the game's budget for freight", () => {
  it("is a set sum in the first month, then what bills brought back lately and a set sum from the reserve", () => {
    const k = T.emission;
    expect(k.enabled && k.refill === 1).toBe(true);
    expect(budgetFd(k, 0, 9e6)).toBe(k.firstMonthFd);
    expect(budgetFd(k, 0, 0)).toBe(k.firstMonthFd);
    expect(budgetFd(k, 1, 9e6)).toBeCloseTo(9e6 + subsidyFd(k, 1), 2);
    expect(subsidyFd(k, 1)).toBeGreaterThan(0);
    // Fewer loads first, lower pay second.
    expect(leverSplit(k, 0.8)).toMatchObject({ rateMult: 1 });
    expect(leverSplit(k, 0.8).volMult).toBeLessThan(1);
    const s = step("where-fd-comes-from", 3, none(GAME_CONFIG));
    expect(s).toContain("After the first month, it's what companies' bills have brought back lately, plus a set amount from the reserve.");
    expect(step("where-fd-comes-from", 3, none(applyLevers(GAME_CONFIG, { "token.emission.refill": 0 })))).not.toContain("After the first month");
  });
});

describe("Miles and the airdrop", () => {
  it("fewer companies than the most each may get would fill never get the whole: up to", () => {
    const { w } = made(GAME_CONFIG);
    const a = T.airdrop;
    expect(w.companies.length).toBeLessThan(1 / a.capShare);
    for (const o of w.companies) o.milesTotal = 1_000;
    launchToken(w);
    const paid = w.companies.reduce((s, o) => s + (o.airdrop?.totalFd ?? 0), 0);
    expect(paid).toBeGreaterThan(0);
    expect(paid).toBeLessThan(a.fd);
    expect(paid).toBeLessThanOrEqual(w.companies.length * a.capShare * a.fd + 0.01);
  });

  it("only the authority's state on the day counts: a company revoked and back has its share", () => {
    const { w, c, x } = made(GAME_CONFIG);
    revoke(w, c, "a test", 10);
    c.authority.status = "active";
    c.liquidatingSince = null;
    c.milesTotal = 1_000;
    launchToken(w);
    expect(c.airdrop!.totalFd).toBeGreaterThan(0);
    expect(step("miles-and-the-airdrop", 6, x)).toContain("whose authority is still revoked that day");
  });

  it("Money's estimate is what Miles alone decide: the config's weight, never more than one company may get", async () => {
    const m = made(GAME_CONFIG);
    const a = T.airdrop;
    const row = async (): Promise<string> => {
      let text = "";
      await withMiniDom((root: MiniEl) => {
        S.tab = "money";
        draw(root, h(RackBody, null));
        text = root.textContent;
      });
      return text;
    };
    // One company in a thousand Miles: 0.1% of them all.
    const other = m.w.companies.find((o) => o.id !== m.c.id) ?? formCompany(m.w, { name: "Salt Flat Freight", role: "carrier", homeHubId: GAME_CONFIG.freight.openMap.start[0]!, strategy: "test", orders: [], freePath: false });
    for (const o of m.w.companies) Object.assign(o, { milesTotal: 0, milesHistory: [] });
    m.c.milesTotal = 1_000;
    other.milesTotal = 999_000;
    const text = await row();
    expect(text).toContain(`Airdrop by your Miles alone≈ ${fd(a.weights.miles * 0.001 * a.fd)} FD`);
    expect(text).toContain(`counts only your Miles, which decide ${fig.pct(a.weights.miles)} of the airdrop. The other ${fig.pct(a.weights.profit)} goes by operating profit. No company gets more than ${fig.pct(a.capShare)} of the airdrop.`);
    expect(text).toContain("above your working capital goes back to the game's reserve");
    // The same sum the launch pays a company with those Miles and no profit.
    for (const o of m.w.companies) Object.assign(o.operating, { revenueFd: 0, costFd: 0 });
    other.milesTotal = 0;
    expect(await row()).toContain(`Airdrop by your Miles alone≈ ${fd(a.capShare * a.fd)} FD`);
    other.milesTotal = 999_000;
    launchToken(m.w);
    expect(m.c.airdrop!.totalFd).toBeCloseTo(a.weights.miles * 0.001 * a.fd, 0);
  });

  it("what a load earns, the day's limits and the split are the config's", () => {
    const m = GAME_CONFIG.miles;
    const x = none(GAME_CONFIG);
    const s = step("miles-and-the-airdrop", 2, x);
    expect(s).toContain(`counts for ${fig.pct(m.onTime.late)}`);
    expect(s).toContain(`barely covers its costs gets ${fig.pct(m.marginClamp[0])} of that`);
    expect(s).toContain(`a rich one gets up to ${fig.pct(m.marginClamp[1])}`);
    expect(s).toContain(`up to ${fig.pct(m.reputationRange[1] - 1)} more`);
    expect(s).toContain(`500 loaded miles, on time: ${fig.n(500 * m.onTime.onTime)} Miles | 500 loaded miles, late: ${fig.n(500 * m.onTime.late)} Miles`);
    const lim = step("miles-and-the-airdrop", 3, x);
    for (const f of [`${fig.n(m.dailyCapPerCompany)} Miles a day`, `first ${m.maxLoadsPerLanePairPerDay} loads a day`, `more than ${fig.pct(m.rateOutlierPct)} above or below`]) expect(lim).toContain(f);
    const a = T.airdrop;
    const split = step("miles-and-the-airdrop", 5, x);
    for (const f of [`The airdrop is up to ${fig.fd(a.fd)} FD`, `${fig.pct(a.weights.miles)} of it is split by Miles`, `${fig.pct(a.weights.profit)} is split by operating profit`, `is ${fig.pct(a.capShare)} of the airdrop`]) expect(split).toContain(f);
  });

  it("the launch pays each share as the lesson says: whole, one part free, the rest spend-only; none to a company with its authority revoked", () => {
    const m = made(GAME_CONFIG);
    const { w, c } = m;
    for (const o of w.companies) o.milesTotal = o.id === c.id ? 9_000 : 0;
    launchToken(w);
    const a = c.airdrop!;
    // One company with all the Miles: held to the most any one can get.
    expect(a.totalFd).toBeCloseTo(T.airdrop.fd * T.airdrop.capShare, 2);
    expect(a.unlockedFd).toBeCloseTo(a.totalFd * T.airdrop.logbook.atLaunch, 0);
    expect(a.lockedFd).toBeCloseTo(a.totalFd - a.unlockedFd, 0);
    expect(sellableFd(w, c)).toBeCloseTo(a.unlockedFd, 0);
    expect(a.logbook!.deadlineDay - dayOf(w.t, w.cfg)).toBe(T.airdrop.logbook.deadlineDays);
    expect(step("miles-and-the-airdrop", 7, m.x)).toContain(`you can only sell ${fig.pct(T.airdrop.logbook.atLaunch)} of it`);
    expect(step("miles-and-the-airdrop", 7, m.x)).toContain(`${fig.n(T.airdrop.logbook.deadlineDays)} game days (${Math.round((T.airdrop.logbook.deadlineDays * GAME_CONFIG.time.realHoursPerGameDayLive) / 24)} real days)`);

    const r = made(GAME_CONFIG);
    r.c.milesTotal = 9_000;
    revoke(r.w, r.c, "a test", 10);
    expect(r.c.milesTotal).toBe(0);
    launchToken(r.w);
    expect(r.c.airdrop ?? null).toBeNull();
  });

  it("follows the way the world pays an airdrop: by the milestone, or by the week", () => {
    const byWeek = none(applyLevers(GAME_CONFIG, { "token.airdrop.logbook.enabled": false }));
    expect(step("miles-and-the-airdrop", 7, byWeek)).toContain(`${T.airdrop.unlockWeeks} weekly slices, one for each week you handle at least ${T.airdrop.loadsPerWeek} loads`);
    const byMilestone = none(applyLevers(GAME_CONFIG, { "token.airdrop.logbook.paidLocked": false }));
    expect(step("miles-and-the-airdrop", 7, byMilestone)).toContain("is never paid");
  });
});

describe("the launch", () => {
  it("leaves the working capital as spend-only FD and takes the rest, the example's sum the engine's", () => {
    const { w, c, x } = made(GAME_CONFIG);
    c.weeklySpend = [];
    const keep = workingCapital(w, c);
    expect(keep).toBe(GAME_CONFIG.holdingCost.minProtectedFd);
    const acct = companyAccount(c.id);
    w.ledger.post(w.t, "faucet:test", acct, 3 * keep - w.ledger.balance(acct), "test");
    for (const o of w.companies) o.milesTotal = 0;
    const r0 = w.ledger.burned();
    launchToken(w);
    const drop = c.airdrop?.totalFd ?? 0;
    expect(w.ledger.balance(acct) - drop).toBeCloseTo(keep, 2);
    expect(lockedFd(w, c)).toBeCloseTo(w.ledger.balance(acct) - (c.airdrop?.unlockedFd ?? 0), 2);
    // What leaves goes back to the game's reserve, and none of it is burned: the lesson says so.
    expect(w.ledger.burned()).toBeCloseTo(r0, 2);
    const s = step("launch-day", 2, x);
    expect(s).toContain("The rest goes back to the game's reserve.");
    expect(s).not.toMatch(/burn/);
    expect(s).toContain(`The night before: ${fig.fd(3 * keep)} FD | Back to the game's reserve: −${fig.fd(2 * keep)} FD | Yours, spend-only: ${fig.fd(keep)} FD`);
    expect(s).toContain(`the last ${GAME_CONFIG.seasonClose.workingCapitalWeeks} weeks`);
    // More spent in those weeks: more kept.
    c.weeklySpend = [20_000, 20_000];
    expect(workingCapital(w, c)).toBe(40_000);
  });

  it("what counts toward the working capital: a bill to the game does, a truck bought doesn't", () => {
    const { w, c, x } = made(GAME_CONFIG, false, 900_000);
    const out = () => w.ledger.outflowCents(companyAccount(c.id)) / 100;
    const before = out();
    const had = w.ledger.balance(companyAccount(c.id));
    expect(applyAction(w, c.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false })).toEqual({ ok: true });
    expect(had - w.ledger.balance(companyAccount(c.id))).toBeGreaterThan(50_000);
    expect(out()).toBeCloseTo(before, 2);
    w.ledger.post(w.t, companyAccount(c.id), "sink:fuel", 1_000, "fuel:test");
    expect(out()).toBeCloseTo(before + 1_000, 2);
    expect(step("launch-day", 2, x)).toContain("what you paid the game to run your company");
    expect(step("launch-day", 2, x)).toContain("Buying a truck doesn't count.");
  });

  it("a stake lost at the launch: the extra trucks have the grace days, a brokerage has no new loads at once", () => {
    const cfg = applyLevers(GAME_CONFIG, { "labor.managers.enabled": false });
    const { w, c, x } = made(cfg, false, 200_000);
    const k = cfg.token.staking;
    const free = k.truckTiers[0]![0];
    c.yard = "large"; // a yard's room for them: the stake is what binds
    while (w.trucksByCompany.get(c.id)!.length < free + 2) createTruck(w, c, "owned", "workhorse", "van");
    expect(stakeFd(w, c, k.truckTiers[1]![1])).toBeNull();
    const b = formCompany(w, { name: "Mesa Lantern Logistics", role: "broker", homeHubId: cfg.freight.openMap.start[0]!, strategy: "test", orders: [], freePath: false });
    w.ledger.post(w.t, "faucet:test", companyAccount(b.id), k.roles.broker, "test");
    expect(stakeFd(w, b, k.roles.broker)).toBeNull();
    dailyStaking(w);
    expect([c.tierGraceDay, brokerLicensed(w, b)]).toEqual([null, true]);
    launchToken(w);
    expect(c.stakedFd).toBe(0);
    expect(brokerLicensed(w, b)).toBe(false);
    dailyStaking(w);
    const parked = () => w.trucksByCompany.get(c.id)!.filter((t) => t.status === "parked").length;
    expect([c.tierGraceDay, parked()]).toEqual([dayOf(w.t, w.cfg) + k.graceDays, 0]);
    w.t += k.graceDays * 1_440;
    dailyStaking(w);
    expect(parked()).toBeGreaterThan(0);
    const s = step("launch-day", 3, x);
    expect(s).toContain(`you have ${k.graceDays} game days to post it again before the extra ones park`);
    expect(s).toContain("A brokerage gets no new loads until its stake is back");
    // With staking off, no word of a stake that let a company do more.
    expect(step("launch-day", 3, none(applyLevers(GAME_CONFIG, { "token.staking.enabled": false })))).not.toContain("post it again");
  });

  it("the trucks, the yard and the people stay; a filing paid in FD ends, its fee counted from that day", () => {
    const { w, c, x } = made(GAME_CONFIG, false, 200_000);
    expect(payFee(w, c, "fd", true)).toBeNull();
    expect(payFee(w, c, "fd", false, 2)).toBeNull();
    expect(feeAuthority(w, c)).toBeNull();
    const before = [w.trucksByCompany.get(c.id)!.length, w.staffByCompany.get(c.id)!.length, c.yard];
    launchToken(w);
    expect([w.trucksByCompany.get(c.id)!.length, w.staffByCompany.get(c.id)!.length, c.yard]).toEqual(before);
    expect(feeAuthority(w, c)).toMatchObject({ usd: T.fees.authorityUsd, sinceDay: dayOf(w.t, w.cfg) });
    expect(w.fees!.co[c.id]!.credit).toBe(0);
    expect(step("launch-day", 4, x)).toContain("Your filing ends that day, and so do weeks you've paid ahead");
    expect(step("launch-day", 4, x)).toContain(`you can't sell FD or add a truck past ${T.fees.includedTrucks}`);
    const kept = none(applyLevers(GAME_CONFIG, { "token.fees.launchEndsBetaPaid": false }));
    expect(step("launch-day", 4, kept)).toContain("carry over. Your filing still counts");
    expect(step("launch-day", 4, none(set(false, false)))).toContain("This world doesn't have company fees");
  });

  it("the auction gives every bid one price and the pool the dollars; its price is the launch's", () => {
    const { w, c, x } = made(GAME_CONFIG);
    const other = w.companies.find((o) => o.id !== c.id)!;
    c.usd.wallet = 300;
    other.usd.wallet = 100;
    expect(bidAuction(w, c, 300)).toBeNull();
    expect(bidAuction(w, other, 100)).toBeNull();
    const at = w.ledger.totals.get("faucet:auction") ?? 0;
    launchToken(w);
    const a = w.token.auction!;
    expect((w.ledger.totals.get("faucet:auction")! - at) / 100).toBeCloseTo(T.launch.auction.trancheFd, 0);
    expect(a.priceUsd).toBeCloseTo(400 / T.launch.auction.trancheFd, 12);
    expect(a.poolUsd).toBeGreaterThanOrEqual(400);
    expect(fdPriceUsd(w)).toBeCloseTo(a.priceUsd, 8);
    expect(bidAuction(w, c, 1)).toBe("the auction closed at launch");
    expect(step("launch-day", 5, x)).toContain(`up to ${fig.fd(T.launch.auction.trancheFd)} FD, and on launch day, every bid gets the same price`);
  });

  it("comes at the end of the year the config names, and the world on screen says whether it has", () => {
    expect(step("launch-day", 1, none(GAME_CONFIG))).toContain(`end of the world's year ${T.betaYears}`);
    const { x } = made(GAME_CONFIG, true);
    expect(tokenLive(x.w!)).toBe(true);
    for (const id of ["what-fd-is", "miles-and-the-airdrop", "launch-day", "selling-fd"]) expect(lessonText(id, x), id).not.toBe(lessonText(id, none(GAME_CONFIG)));
    expect(step("launch-day", 1, x)).toContain("has already launched");
    expect(step("what-fd-is", 3, x)).not.toContain("At the end of the world's year");
  });
});

describe("selling FD", () => {
  it("needs the launch, FD that isn't spend-only and a filed authority; the wait and the taking back are the engine's", () => {
    const m = made(GAME_CONFIG);
    const { w, c, x } = m;
    expect(sellFd(w, c, 100)).toBe("FD isn't on the market yet");
    c.usd.wallet = 1_000;
    expect(bidAuction(w, c, 500)).toBeNull();
    launchToken(w);
    expect(sellFd(w, c, sellableFd(w, c) + 10)).toBe("only unlocked FD can be sold");
    expect(sellFd(w, c, 100)).toMatch(/file your authority first/);
    w.ledger.post(w.t, "faucet:test", companyAccount(c.id), 50_000, "test");
    expect(payFee(w, c, "fd", true)).toBeNull();
    expect(sellFd(w, c, 10_000)).toBeNull();
    expect(c.withdrawals).toHaveLength(1);
    // With no dollars on the exchange, nothing sells (launch-day's step on the exchange says so).
    const dry = made(set(false, false), true);
    dry.w.ledger.post(dry.w.t, "faucet:test", companyAccount(dry.c.id), 50_000, "test");
    dry.w.cfg = applyLevers(set(false, false), { "token.bridge.enabled": false });
    dry.w.token.poolUsd = 0;
    expect(sellFd(dry.w, dry.c, 100)).toBe("the market can't pay even a cent for that");
    expect(step("launch-day", 6, x)).toContain("If nobody has put any dollars in yet, nobody can sell");
    const b = T.bridge;
    const day = dayOf(w.t, w.cfg);
    const s = step("selling-fd", 3, x);
    expect(s).toContain(`If you ask on launch day: ${bridgeDelayDays(w, day)} game days`);
    expect(s).toContain(`${b.delayDays.overDays} game days later, or after that: ${bridgeDelayDays(w, day + b.delayDays.overDays)} game days`);
    const burned = w.ledger.burned();
    expect(cancelWithdrawal(w, c)).toBeNull();
    expect(w.ledger.burned() - burned).toBeCloseTo(10_000 * b.cancelBurn, 2);
    expect(s).toContain(`${fig.pct(b.cancelBurn)} of it is burned`);
  });

  it("the day's limits and the fee are the rules' own, the launch fee left out where the wait outlasts it", () => {
    const x = none(GAME_CONFIG);
    const ex = T.exchange;
    const lim = step("selling-fd", 4, x);
    expect(lim).toContain(`One company: ${fig.pct1(ex.dailySellShareOfPool)} | The whole game: ${fig.pct1(T.bridge.dailyOutflowShareOfPool)}`);
    const { w } = made(GAME_CONFIG, true);
    w.token.poolUsd = 1_000;
    w.token.priceHistory = [2, 2, 2].map((k) => k * fdPriceUsd(w));
    expect(sellLimitShare(w)).toBeLessThan(ex.dailySellShareOfPool);
    expect(lim).toContain("One company's limit gets tighter while FD's price is below its recent average");
    const fee = step("selling-fd", 5, x);
    expect(fee).toContain(`starts at ${fig.pct(ex.sellFeePct)} and goes up with the size of the sale and how often you sell, to ${fig.pct(ex.sellFeeMax)} at most`);
    expect(T.bridge.delayDays.start).toBeGreaterThanOrEqual(ex.launchFee.days);
    expect(fee).not.toContain("launch fee");
    expect(step("selling-fd", 5, none(applyLevers(GAME_CONFIG, { "token.bridge.enabled": false })))).toContain(`which starts at ${fig.pct(ex.launchFee.startPct)}`);
    // The band is off in the page's worlds, so no lesson speaks of the day's price limits.
    expect(ex.priceBand.enabled).toBe(false);
  });

  it("the allowance takes the early-sale tax's place: each is taught only where it is on", () => {
    const tax = /early-sale tax/;
    for (const [name, cfg] of CASES) {
      const on = cfg.token.exchange.allowance.enabled;
      const s = step("selling-fd", 5, none(cfg));
      if (on) expect(s, name).not.toMatch(tax);
      else expect(s, name).toMatch(tax);
      const a = step("selling-fd", 6, none(cfg));
      if (on) expect(a, name).toMatch(/^That fee only covers FD inside your allowance/);
      else expect(a, name).toMatch(/^Some worlds have an allowance, too/);
    }
    const { w } = made(set(false, false), true);
    const k = set(false, false).token.exchange;
    expect(launchTaxRate(w)).toBeCloseTo(k.launchTax.startPct, 9);
    expect(step("selling-fd", 5, none(set(false, false)))).toContain(`starts at ${fig.pct(k.launchTax.startPct)} and falls to ${fig.pct(k.sellFeePct)}`);
  });

  it("what a loaded mile adds and what the charge beyond it is are the engine's", () => {
    const { w, c, x } = made(GAME_CONFIG, true);
    const k = T.exchange.allowance;
    w.allowance = { odo: { [c.id]: k.rampMiles }, cleared: { [c.id]: 0 }, period: { start: 0, miles: 0, rate: 0 }, totals: { grantedFd: 0, usedFd: 0, penaltyFd: 0, paidFd: 0 } };
    const s = step("selling-fd", 6, x);
    expect(s).toContain(`up to ${allowancePerMile(w, c)} FD for each one`);
    expect(s).toContain(`averaged ${fig.n(k.rampMiles)} loaded miles`);
    expect(allowanceFd(w, c)).toBe(0);
    const rate = allowanceRate(w, c, 1_000, T.exchange.sellFeePct);
    expect(s).toContain(`is charged ${fig.pct(rate)}`);
    expect(s).toContain(`Beyond it: ${rate}`);
    // FD the company bought is charged as any other.
    const bare = quoteSale(w, c, 1_000);
    expect(bare.insideFd).toBe(0);
    c.boughtFdOpen = 1_000;
    expect(quoteSale(w, c, 1_000)).toEqual(bare);
    expect(s).toContain("beyond it, even FD you bought, is charged");
    // With the allowance off, FD the company bought is outside the early-sale tax.
    const off = made(set(false, false), true);
    expect(quoteSale(off.w, off.c, 1_000).insideFd).toBe(0);
    off.c.boughtFdOpen = 1_000;
    expect(quoteSale(off.w, off.c, 1_000).insideFd).toBe(1_000);
    expect(step("selling-fd", 5, off.x)).toContain("except on FD you bought");
    // Before the launch a loaded mile adds nothing yet.
    w.token.launchDay = null;
    expect(allowancePerMile(w, c)).toBe(0);
    expect(s).toContain("after the launch");
  });
});

describe("what the fees do to FD", () => {
  it("the two fees and their split are a real company's", () => {
    const { w, c, x } = made(GAME_CONFIG, false, 200_000);
    const s = step("fees-and-burned-fd", 1, x);
    expect(feeAuthority(w, c)!.principalUsd).toBe(T.fees.authorityUsd);
    expect(s).toContain(`costs ${usdCents(T.fees.authorityUsd)}, plus ${T.fees.interestPctMonth}% more each real month`);
    expect(s).toContain(`${usdCents(feeWeekBill(w, c)!.peak.usd)} for up to ${T.fees.includedTrucks} trucks, every ${T.fees.weekDays} game days`);
    const held = w.ledger.balance(FEES_HELD);
    const burned = w.ledger.burned();
    const fd = feeFdFor(w, feeAuthority(w, c)!.usd);
    expect(payFee(w, c, "fd", true)).toBeNull();
    expect(w.ledger.burned() - burned).toBeCloseTo(fd * T.fees.burnShare, 2);
    expect(w.ledger.balance(FEES_HELD) - held).toBeCloseTo(fd * (1 - T.fees.burnShare), 2);
    expect(step("fees-and-burned-fd", 3, x)).toContain(`${fig.pct(T.fees.burnShare)} of it is burned`);
    // A fee takes nothing to the haulers' pot, as the question's reply says.
    expect(w.ledger.balance("pot:haul")).toBe(0);
  });

  it("dollars that cover a bill are split the same way: to the pool's opening before the launch, to buy FD back after it", () => {
    for (const launch of [false, true]) {
      const { w, c, x } = made(GAME_CONFIG, launch);
      const r = w.fees!.co[c.id]!;
      const acct = companyAccount(c.id);
      w.ledger.post(w.t, acct, "sink:fuel", w.ledger.balance(acct), "test");
      Object.assign(r, { dueUsd: T.fees.weekUsd, unpaid: 1, bills: [[T.fees.weekUsd, dayOf(w.t, w.cfg)]] });
      c.usd.wallet = 100;
      const t0 = structuredClone(w.token.treasury);
      expect(applyAction(w, c.id, { type: "pay_fee", in: "fd" })).toEqual({ ok: true });
      const t = w.token.treasury;
      const part = T.fees.weekUsd * T.fees.burnShare;
      expect(launch ? t.buybackQueueUsd - t0.buybackQueueUsd : t.seedEscrowUsd - t0.seedEscrowUsd).toBeCloseTo(part, 6);
      expect(step("fees-and-burned-fd", 3, x)).toContain(launch ? "buys FD to burn" : "goes into the exchange's opening pool");
    }
  });
});

describe("where a new player first reads that FD is a crypto token", () => {
  it("the first lesson says it once and names the course; the School's opening line and Julia's first line in the game say it too", async () => {
    const first = lessonText("what-a-load-is", none(GAME_CONFIG));
    expect(first.match(/crypto token/g)).toHaveLength(1);
    expect(first).toContain(`The next course, ${COURSES[1]!.title}, explains the rest`);
    expect(SCHOOL.intro).toContain("LANES is a crypto game");
    expect(SCHOOL.intro).toContain("FD, its crypto token");
    expect(ARRIVAL.fd).toContain("it's a crypto token");
    await withMiniDom((root: MiniEl) => {
      S.game = null as never;
      draw(root, h(School, null));
      expect(root.textContent).toContain(SCHOOL.intro);
      expect(root.textContent).toContain(COURSES[1]!.blurb);
    });
  });

  it("the walkthrough's step on Miles says what they become, as the launch does it", () => {
    for (const cfg of [GAME_CONFIG, GAME_RUN]) {
      const s = walkSteps(cfg).find((x) => x.id === "miles")!.say.join(" ");
      expect(s).toContain(`at the end of the world's year ${cfg.token.betaYears}, your Miles help decide your share of the airdrop`);
      expect(s).not.toContain("We'll announce");
    }
  });
});

import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { addTruck, dayOf, driverFatigue, newStaff, seatDriver, type Company, type StandingOrder, type Truck, type World } from "@lanes/engine";
import { oddsAt } from "../src/bidrail.js";
import { boardRows } from "../src/board.js";
import { CALL } from "../src/copy-call.js";
import { LEAVES } from "../src/copy-leaves.js";
import { DEFAULT_ORDERS, PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { satShown, satWords } from "../src/leaves.js";
import { homeRunLine, otherBidsBest, wouldBidOf, wouldBookOf } from "../src/limitsui.js";
import { pauseForIdle } from "../src/logic.js";
import { emptyRun } from "../src/rolling.js";
import { readSits, spellsOf, type Spell } from "../src/sitlog.js";
import { bookableNow, homeDaysOf, homeTap, noLoadHours } from "../src/sitsui.js";
import { S } from "../src/state.js";
import { atHomeMarket, whenAt } from "../src/windowsui.js";
import { answerCall, callId, callView, chooseCall, deviceMem, dominates, freshMem, homeCallStands, keepMem, liveOf, oddsWords, pauseForCall, type CallView, type LiveCall } from "../src/yourcall.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Your call: one decision a round window on the Truck tab, beside what the dispatcher will do. A month of test worlds hour by
 * hour on the player's dispatcher (PLAYER_DISPATCHER_ORDERS), every figure checked against the function it comes from; the
 * gate, the back-offs, the test clock's pause and the page lines that place the slip.
 */
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");

/** A browser's timer, media query and storage for the page's state; S.game the test world. */
function withPage(g: TestGame): () => void {
  const g0 = globalThis as { window?: unknown; localStorage?: unknown; performance?: unknown };
  const hadWindow = "window" in g0;
  const hadStore = "localStorage" in g0;
  if (!hadWindow) g0.window = { setTimeout: () => 0, clearTimeout: () => undefined, matchMedia: () => ({ matches: false }), innerHeight: 800, innerWidth: 1280 };
  if (!hadStore) {
    const m = new Map<string, string>();
    g0.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  }
  S.game = g as never;
  return () => {
    S.game = null;
    S.toast = null;
    S.confirm = null;
    S.tapConfirm = null;
    S.speed = 0;
    if (!hadWindow) delete g0.window;
    if (!hadStore) delete g0.localStorage;
  };
}

/** A new world, the player's carrier at Los Angeles with the player's dispatcher, its first load booked by hand. */
async function started(seed: number, orders: StandingOrder[] = PLAYER_DISPATCHER_ORDERS): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Call Freight", "oo", "LAX")!;
  expect(g.act({ type: "set_standing_orders", orders }).ok).toBe(true);
  for (let h = 0; h < 6; h++) g.stepHour();
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  return { g, c, truck };
}
function bookFirst(g: TestGame, c: Company, t: Truck): void {
  const w = g.w;
  const rows = boardRows(w, c, t, { dest: "any", maxDh: Infinity, query: "" }).filter((r) => bookableNow(w, c, t, r) && r.profitBook > 0);
  const r = rows.sort((a, b) => b.profitBook - a.profitBook)[0]!;
  expect(g.act({ type: "book_load", truckId: t.id, loadId: r.l.id }).ok).toBe(true);
  // The owner's first bid by hand is behind it: the dispatcher bids on its own from here (freeEntry.firstBidByHand).
  c.firstHandBidDay = 0;
}
/** A second truck with a hired driver, idle where the first stands. */
function secondTruck(g: TestGame, c: Company, a: Truck): Truck {
  const w = g.w;
  const b = addTruck(w, c, "owned", "workhorse", a.trailer);
  const s = newStaff(w, "driver", 0.6, 0.6);
  s.status = "employed";
  s.companyId = c.id;
  s.pay = 0.6;
  w.staffByCompany.get(c.id)!.push(s);
  seatDriver(w, s, b);
  b.place = b.targetPlace = a.place;
  b.hub = b.targetHub = a.hub;
  b.idleSinceT = a.idleSinceT;
  return b;
}

/**
 * A spell of `hours` at `hub` put on the company's record through the hour's own reader (sitlog.ts readSits), the truck's
 * own fields put back after. Returns the undo: the record as it was.
 */
function satAt(w: World, c: Company, t: Truck, hub: number, hours: number): () => void {
  const store = spellsOf(w, c) as { open: Map<number, unknown>; spells: Spell[] };
  const open = new Map(store.open);
  const n = store.spells.length;
  const was = { status: t.status, hub: t.hub, loadId: t.loadId, idleSinceT: t.idleSinceT, sitSinceT: t.sitSinceT };
  Object.assign(t, { status: "idle", hub, loadId: null, idleSinceT: w.t - hours * 60, sitSinceT: undefined });
  readSits(w);
  Object.assign(t, { status: "loaded", loadId: 1 });
  readSits(w);
  Object.assign(t, was);
  return () => {
    store.spells.length = n;
    store.open.clear();
    for (const [k, v] of open) store.open.set(k, v);
  };
}

interface Month {
  views: { day: number; win: number; v: CallView | null }[];
  problems: string[];
  k1: number;
  k2: number;
  /** The dispatcher's roads whose end was read with and without a spell on the record. */
  sat: number;
  kinds: Set<string>;
  backoff: string[];
}

/** Thirty game days hour by hour, every call read and checked against the functions its figures come from. */
async function month(seed: number, opts: { bookNow?: boolean; two?: boolean } = {}): Promise<Month> {
  // The player's dispatcher beside the home rule every company joins with (game.ts DEFAULT_ORDERS' homeTime).
  const home = DEFAULT_ORDERS.find((o) => o.kind === "homeTime")!;
  const orders = [...PLAYER_DISPATCHER_ORDERS, home, ...(opts.bookNow ? [DEFAULT_ORDERS.find((o) => o.kind === "bookNow")!] : [])];
  const { g, c, truck } = await started(seed, orders);
  const done = withPage(g);
  const out: Month = { views: [], problems: [], k1: 0, k2: 0, sat: 0, kinds: new Set(), backoff: [] };
  try {
    const w = g.w;
    bookFirst(g, c, truck);
    if (opts.two) secondTruck(g, c, truck);
    let frozenAt = new Map<string, number>();
    let k1Checked = false;
    let k2Checked = false;
    for (let h = 0; h < 30 * 24; h++) {
      g.stepHour();
      const v = callView(w, c);
      out.views.push({ day: dayOf(w.t, w.cfg), win: w.round, v });
      if (!v || v.kind === "fold") continue;
      const live = v.live;
      const call = live.call;
      const t = w.trucks[call.truckId - 1]!;
      const id = callId(call, w.round);
      const say = (x: string) => out.problems.push(`day ${dayOf(w.t, w.cfg)} ${whenAt(w, w.t)} ${id}: ${x}`);
      out.kinds.add(`${call.kind}:${call.d.kind}/${call.y.kind}`);
      // The gate, every hour it stands.
      if (t.nextLoadId !== undefined) say("a truck booked ahead");
      if (w.manualBids.has(t.id)) say("a hand bid stands");
      if (t.status === "idle" && (noLoadHours(w, t) ?? 0) >= 24) say("idle a day or more");
      if (!frozenAt.has(id)) frozenAt = new Map([[id, w.t]]);
      if (call.kind === "two") {
        out.k1++;
        if (!(live.y.fig > 0)) say(`your road loses money: ${live.y.fig}`);
        if (call.y.kind !== "same" && call.y.loadId === call.d.loadId) say("your load is the dispatcher's");
        if (call.y.kind === "same" && call.y.loadId !== call.d.loadId) say("the same load is another");
        if (frozenAt.get(id) === w.t && live.stake < 100) say(`stake ${live.stake}`);
        if ((call.y.kind === "warm" || call.y.kind === "same") && frozenAt.get(id) === w.t && dominates(w, call, live.d.fig, live.y.fig) !== null) say("one side wins on every count");
        if (call.d.kind === "book") {
          const look = wouldBookOf(w, c, t)!;
          const row = boardRows(w, c, t, { dest: "any", maxDh: Infinity, query: "", id: look.loadId })[0]!;
          if (look.loadId !== call.d.loadId) say("the look books another load");
          if (live.d.fig !== row.profitBook) say(`D ${live.d.fig} vs the row's ${row.profitBook}`);
          if (!live.d.lines[0]!.includes(whenAt(w, look.lookT))) say("the look's minute");
        }
        if (call.d.kind === "bid") {
          const ans = wouldBidOf(w, c, t)!;
          const b = ans.bids.find((x) => x.loadId === call.d.loadId);
          const top = otherBidsBest(w, c, t, { ...ans, bids: b ? [b] : [] }).top;
          if (!b || !top) say("the bid is not the dispatcher's");
          else {
            if (live.d.fig !== top.profitFd) say(`D ${live.d.fig} vs otherBidsBest ${top.profitFd}`);
            if (!live.d.lines[0]!.includes(`${top.rate}/mi`) || !live.d.lines[0]!.includes(whenAt(w, ans.roundT))) say(`the bid's rate and round: ${live.d.lines[0]}`);
          }
          const l = w.loads.get(call.d.loadId!)!;
          if (live.d.lines[1] !== oddsWords(w, l, call.d.odds)) say("the odds words");
          if (frozenAt.get(id) === w.t && b) {
            const o = oddsAt(w, l, b.rate);
            if (JSON.stringify(o) !== JSON.stringify(call.d.odds)) say("the odds at the freeze");
          }
        }
        if (call.d.kind === "wait" && live.d.fig >= 0) say("a wait that costs nothing");
        // Where the dispatcher's load ends, a place the company's trucks sat a day or more is said in the sheet's words; with
        // no such spell on the record, nothing is.
        const dl = call.d.loadId === null ? undefined : w.loads.get(call.d.loadId);
        if (dl && out.sat < 3 && dl.dest !== c.homeHub && satShown(w, c, dl.dest) === null) {
          out.sat++;
          if (liveOf(w, c, call)?.d.warn !== null) say("a sat line with no spell on the record");
          const undo = satAt(w, c, t, dl.dest, 30);
          const rec = satShown(w, c, dl.dest);
          const want = rec ? LEAVES.sheetSat(satWords(w, rec)) : null;
          const got = liveOf(w, c, call)?.d.warn ?? null;
          undo();
          if (!want || got !== want || !/^You sat there for 1\u00a0d\u00a06\u00a0h on [A-Z][a-z]{2} \d{1,2}\.$/.test(got)) say(`the sat line: ${got}`);
          if (satShown(w, c, dl.dest) !== null || liveOf(w, c, call)?.d.warn !== null) say("the record was not put back");
        }
        // A limit's line that names the profit names your road's own figure.
        const named = live.y.warn?.match(/[+−]\d{1,3}(?:,\d{3})*/)?.[0];
        if (named && named !== live.y.figText) say(`the limit's line names ${named}, the figure is ${live.y.figText}`);
        // The K1 back-off, on this world as it stands: quiet the day it went quiet, back the day after.
        if (!k1Checked) {
          k1Checked = true;
          const today = dayOf(w.t, w.cfg);
          const quiet = chooseCall(w, c, { ...freshMem(), k1Leaves: 2, quietDay: today });
          const back = chooseCall(w, c, { ...freshMem(), k1Leaves: 2, quietDay: today - 1 });
          const one = chooseCall(w, c, { ...freshMem(), k1Leaves: 1, quietDay: null });
          out.backoff.push(`k1 quiet:${quiet?.kind ?? "none"} back:${back?.kind ?? "none"} one:${one?.kind ?? "none"}`);
        }
      } else {
        out.k2++;
        const run = emptyRun(w, t, t.hub, c.homeHub);
        const ask = homeTap(w, c, t, "days", homeDaysOf(w, c)).ask;
        if (live.y.figText !== `−${run.fd}`) say(`the run's figure ${live.y.figText} vs ${run.fd}`);
        if (!ask.includes(run.mi) || !ask.includes(run.fd)) say("the confirm's run");
        if (!live.y.lines[0]!.includes(`${run.mi} mi`)) say("the run's miles");
        if (atHomeMarket(w, c, t)) say("inside the home radius");
        if (call.d.kind === "ordered" && live.d.lines[0] !== homeRunLine(w, c, t, wouldBidOf(w, c, t), false)) say("the run home's line is not the truck card's");
        if (live.tired && !homeCallStands(t.id)) say("the tired card would stand beside it");
        if (!k2Checked) {
          k2Checked = true;
          const today = dayOf(w.t, w.cfg);
          const f = driverFatigue(w, t);
          const left = (day: number, fatigue: number) => chooseCall(w, c, { ...freshMem(), k2: { [String(t.id)]: { day, fatigue } } });
          const home = (x: ReturnType<typeof left>) => (x?.kind === "home" && x.truckId === t.id ? "home" : "none");
          out.backoff.push(`k2 today:${home(left(today, f))} older:${home(left(today - 3, f))} tireder:${home(left(today, f - 0.1))} day1:${home(left(today - 1, f - 0.05))}`);
        }
      }
    }
  } finally {
    done();
  }
  return out;
}

/** The windows and days a month showed calls in: one call a window, two a day at most, one identity a window. */
function counts(m: Month): { perWin: Map<number, Set<string>>; perDay: Map<number, Set<string>> } {
  const perWin = new Map<number, Set<string>>();
  const perDay = new Map<number, Set<string>>();
  for (const x of m.views) {
    if (!x.v || x.v.kind === "fold") continue;
    const id = callId(x.v.live.call, x.win);
    (perWin.get(x.win) ?? perWin.set(x.win, new Set()).get(x.win)!).add(id);
    (perDay.get(x.day) ?? perDay.set(x.day, new Set()).get(x.day)!).add(id);
  }
  return { perWin, perDay };
}

describe("Your call over a month of test worlds", () => {
  const months: Month[] = [];
  beforeAll(async () => {
    months.push(await month(5_050));
    months.push(await month(7_321, { bookNow: true, two: true }));
  }, 240_000);

  it("shows calls, of both kinds", () => {
    const k1 = months.reduce((s, m) => s + m.k1, 0);
    const k2 = months.reduce((s, m) => s + m.k2, 0);
    expect(k1).toBeGreaterThan(0);
    expect(k2).toBeGreaterThan(0);
    const kinds = new Set(months.flatMap((m) => [...m.kinds]));
    for (const k of ["two:wait/mark", "two:bid/mark", "two:book/mark", "home:ordered/home"]) expect([...kinds], k).toContain(k);
  });

  it("one call a window and two a day at most, its kind, truck and loads the same all window", () => {
    for (const m of months) {
      const { perWin, perDay } = counts(m);
      for (const [win, ids] of perWin) expect(ids.size, `window ${win}`).toBe(1);
      for (const [day, ids] of perDay) expect(ids.size, `day ${day}`).toBeLessThanOrEqual(2);
    }
  });

  it("never a call again in a window after it folds", () => {
    for (const m of months) {
      const folded = new Set<number>();
      for (const x of m.views) {
        if (x.v?.kind === "fold") folded.add(x.win);
        else if (x.v && folded.has(x.win)) throw new Error(`window ${x.win}: a call after the fold`);
      }
    }
  });

  it("every figure from its function: the board row, the look, the dispatcher's bid and its odds, the run home", () => {
    for (const m of months) expect(m.problems).toEqual([]);
  });

  it("the dispatcher's end names a place the company's trucks sat a day or more, and nothing without one", () => {
    expect(months.reduce((s, m) => s + m.sat, 0)).toBeGreaterThan(0);
  });

  it("backs off: two Leaves quiet two roads for the day; a Leave quiets the run home until 3 days or 0.1 more fatigue", () => {
    const all = months.flatMap((m) => m.backoff);
    const k1 = all.filter((x) => x.startsWith("k1"));
    const k2 = all.filter((x) => x.startsWith("k2"));
    expect(k1.length).toBeGreaterThan(0);
    expect(k2.length).toBeGreaterThan(0);
    for (const x of k1) {
      expect(x).toContain("quiet:none");
      expect(x).toMatch(/back:two/);
      expect(x).toMatch(/one:two/);
    }
    for (const x of k2) expect(x).toBe("k2 today:none older:home tireder:home day1:none");
  });
});

describe("Your call's gate", () => {
  it("no call before the first load by hand, with the dispatcher off, or for a truck whose hand bid stands", async () => {
    const { g, c, truck } = await started(5_050);
    const done = withPage(g);
    try {
      const w = g.w;
      for (let h = 0; h < 48; h++) {
        g.stepHour();
        expect(callView(w, c)).toBeNull();
      }
      bookFirst(g, c, truck);
      // The dispatcher's bids switched off: nothing to set beside.
      expect(g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "bid") }).ok).toBe(true);
      for (let h = 0; h < 24 * 10; h++) {
        g.stepHour();
        expect(chooseCall(w, c, freshMem())).toBeNull();
      }
      expect(g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS }).ok).toBe(true);
      // Until a call stands, then a bid by hand on the truck: it folds to the bid, and no call is chosen for the truck.
      let live: LiveCall | null = null;
      for (let h = 0; h < 24 * 30 && !live; h++) {
        g.stepHour();
        const v = callView(w, c);
        if (v?.kind === "live" && v.live.call.kind === "two") live = v.live;
      }
      expect(live).not.toBeNull();
      const t = w.trucks[live!.call.truckId - 1]!;
      // A bid by hand on one of the call's own loads (or the board's), the first the engine takes.
      const ids = [live!.call.y.loadId, live!.call.d.loadId, ...boardRows(w, c, t, { dest: "any", maxDh: Infinity, query: "" }).map((r) => r.l.id)].filter((x): x is number => x !== null);
      const row = ids.map((id) => boardRows(w, c, t, { dest: "any", maxDh: Infinity, query: "", id })[0]).find((r) => r && g.act({ type: "place_bid", truckId: t.id, loadId: r.l.id, rate: r.suggest ?? r.l.bookNow }).ok);
      expect(row).toBeDefined();
      expect(w.manualBids.get(t.id)?.loadId).toBe(row!.l.id);
      expect(chooseCall(w, c, freshMem())?.truckId ?? null).not.toBe(t.id);
      const v = callView(w, c);
      expect(v?.kind === "live").toBe(false);
      if (v?.kind === "fold" && row!.l.id !== live!.call.y.loadId) expect(v.line.startsWith("Your call: bid")).toBe(true);
    } finally {
      done();
    }
  }, 120_000);
});

describe("Your call's pause on the test clock", () => {
  it("pauses a day in six seconds once a game day at most, never beside the idle pause, gives back the held speed, and stops after two left", async () => {
    const { g, c, truck } = await started(5_050);
    const done = withPage(g);
    try {
      const w = g.w;
      bookFirst(g, c, truck);
      S.speed = 3;
      const pauses: { day: number; hour: number }[] = [];
      const idleHours = new Set<number>();
      // As main.tsx: the idle pause first, the call's only where it didn't; the player sets the clock going again after
      // the idle pause.
      const tick = (): boolean => {
        g.stepHour();
        if (pauseForIdle()) {
          idleHours.add(Math.floor(w.t / 60));
          S.speed = 3;
          return false;
        }
        return pauseForCall();
      };
      let quietCalls = 0;
      const seen = new Set<string>();
      for (let h = 0; h < 24 * 40; h++) {
        const paused = tick();
        const v = callView(w, c);
        const fresh = v?.kind === "live" && !seen.has(callId(v.live.call, w.round));
        if (v?.kind === "live") seen.add(callId(v.live.call, w.round));
        if (!paused) {
          if (fresh && pauses.length >= 2 && v.live.call.kind === "home") quietCalls++;
          continue;
        }
        expect(S.speed).toBe(0);
        expect(v?.kind).toBe("live");
        pauses.push({ day: dayOf(w.t, w.cfg), hour: Math.floor(w.t / 60) });
        if (pauses.length === 1) {
          // Leave it: the held speed comes back, the pause being the call's own.
          answerCall(w, c, "leave");
          expect(S.speed).toBe(3);
          expect(deviceMem(w, c).pauseRun).toBe(1);
        } else {
          // The clock set going again without an answer: the second paused call let run.
          S.speed = 3;
          pauseForCall();
          expect(deviceMem(w, c).pauseRun).toBe(2);
        }
      }
      // Two paused calls left or let run: no third pause, though a run home came after them.
      expect(pauses.length).toBe(2);
      expect(quietCalls).toBeGreaterThan(0);
      expect(new Set(pauses.map((p) => p.day)).size).toBe(2);
      for (const p of pauses) expect(idleHours.has(p.hour)).toBe(false);
      // A call taken (Open the bid) brings the pause back.
      let taken = false;
      let again = false;
      for (let h = 0; h < 24 * 30 && !again; h++) {
        const paused = tick();
        const v = callView(w, c);
        if (!taken && v?.kind === "live") {
          answerCall(w, c, "bid");
          taken = true;
          expect(deviceMem(w, c).pauseRun).toBe(0);
          continue;
        }
        if (paused) {
          again = true;
          // The player moved the clock to Day a minute meanwhile: Leave it doesn't take it back to the pause's speed.
          S.speed = 2;
          answerCall(w, c, "leave");
          expect(S.speed).toBe(2);
        }
      }
      expect(taken).toBe(true);
      expect(again).toBe(true);
    } finally {
      done();
    }
  }, 240_000);

  it("never pauses the live world, or below a day in six seconds", async () => {
    const { g, c, truck } = await started(5_050);
    const done = withPage(g);
    try {
      bookFirst(g, c, truck);
      const live = { kind: "live", w: g.w, player: c, carrier: c, inView: "carrier" };
      for (let h = 0; h < 24 * 30; h++) {
        g.stepHour();
        S.game = live as never;
        S.speed = 4;
        expect(pauseForCall()).toBe(false);
        S.game = g as never;
        S.speed = 2;
        expect(pauseForCall()).toBe(false);
        expect(S.speed).toBe(2);
      }
    } finally {
      done();
    }
  }, 120_000);
});

describe("Your call on the page", () => {
  const fleet = src("ui", "panels", "Fleet.tsx");
  const page = src("page.html");
  const slip = src("ui", "YourCall.tsx");
  it("sits on the Truck tab under the delivered card, before the order offers", () => {
    const a = fleet.indexOf("<DeliveredCard />");
    const b = fleet.indexOf("<YourCall />");
    const d = fleet.indexOf("<OrderOffers />");
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(d).toBeGreaterThan(b);
  });
  it("the tired card leaves out a truck whose run home stands as a call", () => {
    expect(fleet).toContain("tiredTrucks().filter((t) => !homeCallStands(t.id))");
    expect(slip).toContain("`tired:${t.id}`");
  });
  it("comes in by Full's slide and Calm's fade, and nothing under Still; no portrait", () => {
    expect(page).toMatch(/html\[data-motion="full"\] \.card\.yourcall \{ animation: yc-drop 180ms/);
    expect(page).toMatch(/html\[data-motion="calm"\] \.card\.yourcall \{ animation: yc-fade 120ms/);
    expect(page).not.toMatch(/data-motion="still"\][^{]*yourcall/);
    expect(slip).not.toContain("portrait");
  });
  it("the Truck tab's dot and the test clock's pause are wired", () => {
    expect(src("ui", "Rack.tsx")).toContain('id === "fleet" && on !== "fleet" && callDot()');
    expect(src("main.tsx")).toContain("pauseForIdle() || pauseForCall();");
  });
  it("says nothing it may not", () => {
    const words = Object.values(CALL)
      .map((x) => (typeof x === "function" ? (x as (...a: unknown[]) => string)("Ana", "1", "2", 3) : x))
      .join(" ");
    expect(words).not.toMatch(/\b(earn|earns|earned|reward|bonus|token)/i);
  });
});

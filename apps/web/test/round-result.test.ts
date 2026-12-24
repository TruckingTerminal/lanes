import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { dayOf, dispatchLogOf, logDispatch, type Company, type DispatchLogEntry, type StandingOrder, type World } from "@lanes/engine";
import { shortDate } from "../src/format.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { placeWithState, roundHH } from "../src/limitsui.js";
import { rivalLately } from "../src/ranks.js";
import { lastRound, noteRound, roundLine, takerLine, takers, wonSplit, type BidEntry, type RoundResult } from "../src/roundresult.js";
import { S } from "../src/state.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * The round (roundresult.ts): what the dispatcher's bids at the last board round did, the carriers that took its loads, the
 * dispatcher's one line, the toast once a round and the kept rival's line on Ranks, all from the dispatcher's log.
 */
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");

const withGame = async <T,>(g: TestGame, run: () => T | Promise<T>): Promise<T> => {
  const g0 = globalThis as { window?: unknown; localStorage?: unknown };
  const hadWindow = "window" in g0;
  const hadStore = "localStorage" in g0;
  if (!hadWindow) g0.window = { setTimeout: () => 0, clearTimeout: () => undefined, matchMedia: () => ({ matches: false }) };
  if (!hadStore) {
    const m = new Map<string, string>();
    g0.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  }
  S.game = g as never;
  try {
    return await run();
  } finally {
    S.game = null;
    S.toast = null;
    S.speed = 0;
    if (!hadWindow) delete g0.window;
    if (!hadStore) delete g0.localStorage;
  }
};

/** A new company with the dispatcher on, its first load counted as booked by hand. */
async function dispatching(seed: number, start: "oo" | "fleet" = "fleet"): Promise<{ g: TestGame; c: Company }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Round Test Haul", start, "ATL")!;
  c.firstHandBidDay = 0;
  const orders: StandingOrder[] = PLAYER_DISPATCHER_ORDERS.map((o) => ({ ...o }));
  expect(g.act({ type: "set_standing_orders", orders }).ok).toBe(true);
  return { g, c };
}

/** What a round's line should say, read straight from the log's entries of the world's last round. */
function direct(w: World, c: Company): { n: number; won: number; lost: number; open: number } | null {
  const bids = dispatchLogOf(w, c.id).filter((e): e is BidEntry => e.kind === "bid" && e.round === w.round && e.result !== "pending");
  if (bids.length === 0) return null;
  const loads = [...new Set(bids.map((e) => e.loadId))];
  const truckWon = new Set(bids.filter((e) => e.result === "won").map((e) => e.truckId));
  let won = 0;
  let lost = 0;
  let open = 0;
  for (const id of loads) {
    const es = bids.filter((e) => e.loadId === id);
    if (es.some((e) => e.result === "won")) won++;
    else if (es.some((e) => e.lostTo && e.lostTo.companyId !== c.id)) lost++;
    else if (es.some((e) => !e.lostTo && !truckWon.has(e.truckId))) open++;
  }
  return won + lost + open === 0 ? null : { n: won + lost + open, won, lost, open };
}

interface Played {
  g: TestGame;
  c: Company;
  rounds: { round: number; r: RoundResult | null; d: ReturnType<typeof direct>; line: string | null; short: string | null }[];
  texts: string[];
}
const PLAYED = new Map<number, Promise<Played>>();
/** Fourteen game days with the dispatcher on, each round's lastRound beside the log's own count, and every line said. */
function played(seed: number): Promise<Played> {
  const had = PLAYED.get(seed);
  if (had) return had;
  const p = (async () => {
    const { g, c } = await dispatching(seed);
    const w = g.w;
    const rounds: Played["rounds"] = [];
    const texts: string[] = [];
    let seen = w.round;
    const end = w.t + 14 * w.cfg.time.gameMinutesPerDay;
    while (w.t < end) {
      g.stepHour();
      if (w.round === seen) continue;
      seen = w.round;
      const r = lastRound(w, c);
      const line = r ? roundLine(w, r) : null;
      const short = r ? roundLine(w, r, true) : null;
      rounds.push({ round: w.round, r, d: direct(w, c), line, short });
      if (line) texts.push(line, short!);
      for (const t of takers(w, c)) {
        const s = takerLine(w, t);
        if (s) texts.push(s);
        const rival = w.companies[t.companyId - 1]!;
        const lately = rivalLately(w, c, rival);
        if (lately) texts.push(lately);
      }
    }
    return { g, c, rounds, texts };
  })();
  PLAYED.set(seed, p);
  return p;
}

const SEEDS = [9_101, 9_202];

describe("the round's result (roundresult.ts lastRound)", () => {
  for (const seed of SEEDS) {
    it(`agrees with the dispatcher's log at every round over 14 days (seed ${seed})`, async () => {
      const { rounds } = await played(seed);
      expect(rounds.length).toBeGreaterThanOrEqual(27);
      let bidRounds = 0;
      for (const x of rounds) {
        if (!x.d) {
          expect(x.r).toBeNull();
          continue;
        }
        bidRounds++;
        expect(x.r).not.toBeNull();
        const r = x.r!;
        expect(r.round).toBe(x.round);
        expect({ n: r.n, won: r.won.length, lost: r.lost.length, open: r.open.length }).toEqual(x.d);
        for (const e of r.won) expect(e.result).toBe("won");
        for (const e of r.lost) expect(e.result === "lost" && e.lostTo.companyId > 0).toBe(true);
        for (const e of r.open) expect(e.result === "lost" && e.lostTo === undefined).toBe(true);
      }
      expect(bidRounds).toBeGreaterThan(3);
    }, 300_000);
  }

  it("a load another carrier took gives the named line, with both rates as the log has them", async () => {
    const { g, c } = await dispatching(9_303, "oo");
    const w = g.w;
    const rival = w.companies.find((x) => x.id !== c.id && x.role === "carrier")!;
    const truckId = w.trucksByCompany.get(c.id)![0]!.id;
    const [p0, p1, p2, p3] = [0, 1, 2, 3].map((i) => w.net.places.findIndex((x, j) => j >= i * 40 && x.state !== undefined && x.state !== "")) as [number, number, number, number];
    w.round += 1;
    const base = { t: w.t, round: w.round, truckId, order: 0, atFloor: false, breakEven: 2, netFd: 100 } as const;
    logDispatch(w, c, { ...base, kind: "bid", loadId: 900_001, result: "won", rate: 3.4, profitFd: 228, fromPlace: p2, toPlace: p3 } as DispatchLogEntry);
    logDispatch(w, c, { ...base, kind: "bid", truckId: truckId + 1_000, loadId: 900_002, result: "lost", rate: 3.17, profitFd: 410, lostTo: { companyId: rival.id, rate: 2.65, name: "Ruiz Bros." }, fromPlace: p0, toPlace: p1 } as DispatchLogEntry);
    logDispatch(w, c, { ...base, kind: "bid", truckId: truckId + 1_001, loadId: 900_003, result: "lost", rate: 2.9, profitFd: 120, lostTo: { companyId: rival.id, rate: 2.5, name: "Ruiz Bros." }, fromPlace: p2, toPlace: p1 } as DispatchLogEntry);
    const r = lastRound(w, c)!;
    expect({ n: r.n, won: r.won.length, lost: r.lost.length, open: r.open.length }).toEqual({ n: 3, won: 1, lost: 2, open: 0 });
    const lane = `${placeWithState(w, p0)} → ${placeWithState(w, p1)}`;
    expect(roundLine(w, r)).toBe(`${roundHH(w, w.t)} round: won 1 of 3. Ruiz Bros. took ${lane} at 2.65; your dispatcher bid 3.17.`);
    expect(roundLine(w, r, true)).toContain(`took ${w.net.places[p0]!.name} → ${w.net.places[p1]!.name} at 2.65`);
    expect(wonSplit(roundLine(w, r))).toMatchObject({ won: 1 });
    const split = wonSplit(roundLine(w, r))!;
    expect(`${split.before}${split.won}${split.after}`).toBe(roundLine(w, r));
    // The taker: two loads since the round's day, in the toast's second line and on Ranks.
    const t = takers(w, c).find((x) => x.companyId === rival.id)!;
    expect(t.n).toBe(2);
    expect(takerLine(w, t)).toBe(`Ruiz Bros. has taken 2 loads you bid on since ${shortDate(dayOf(w.t, w.cfg))}.`);
    expect(rivalLately(w, c, rival)).toBe(`Took 2 loads you bid on since ${shortDate(dayOf(w.t, w.cfg))}, the last ${w.net.places[p2]!.name} to ${w.net.places[p1]!.name}.`);
    // One load won alone, and a round no carrier took.
    w.round += 1;
    logDispatch(w, c, { ...base, round: w.round, kind: "bid", loadId: 900_004, result: "won", rate: 3.17, profitFd: 228, fromPlace: p0, toPlace: p1 } as DispatchLogEntry);
    expect(roundLine(w, lastRound(w, c)!)).toBe(`${roundHH(w, w.t)} round: won ${lane} at 3.17/mi, +228.`);
    w.round += 1;
    logDispatch(w, c, { ...base, round: w.round, kind: "bid", loadId: 900_014, result: "won", rate: 2.01, profitFd: 0.3, fromPlace: p0, toPlace: p1 } as DispatchLogEntry);
    expect(roundLine(w, lastRound(w, c)!)).toBe(`${roundHH(w, w.t)} round: won ${lane} at 2.01/mi, no profit.`);
    w.round += 1;
    logDispatch(w, c, { ...base, round: w.round, kind: "bid", loadId: 900_005, result: "won", rate: 3.17, profitFd: 228, fromPlace: p0, toPlace: p1 } as DispatchLogEntry);
    logDispatch(w, c, { ...base, round: w.round, truckId: truckId + 1_000, kind: "bid", loadId: 900_006, result: "won", rate: 3.17, profitFd: 228, fromPlace: p0, toPlace: p1 } as DispatchLogEntry);
    expect(roundLine(w, lastRound(w, c)!)).toBe(`${roundHH(w, w.t)} round: won 2 of 2.`);
    w.round += 1;
    logDispatch(w, c, { ...base, round: w.round, kind: "bid", loadId: 900_007, result: "lost", rate: 3.17, profitFd: 228, fromPlace: p0, toPlace: p1 } as DispatchLogEntry);
    expect(roundLine(w, lastRound(w, c)!)).toBe(`${roundHH(w, w.t)} round: won 0 of 1. No carrier took ${lane} at the round.`);
    // A bid dropped because its truck won another load is not a load lost.
    w.round += 1;
    logDispatch(w, c, { ...base, round: w.round, kind: "bid", loadId: 900_008, result: "won", rate: 3.17, profitFd: 228, fromPlace: p0, toPlace: p1 } as DispatchLogEntry);
    logDispatch(w, c, { ...base, round: w.round, kind: "bid", loadId: 900_009, result: "lost", rate: 3.0, profitFd: 300, fromPlace: p2, toPlace: p3 } as DispatchLogEntry);
    const one = lastRound(w, c)!;
    expect({ n: one.n, dropped: one.dropped }).toEqual({ n: 1, dropped: 1 });
    // The window closes at the next round the dispatcher bid nothing in.
    w.round += 1;
    expect(lastRound(w, c)).toBeNull();
  }, 120_000);

  for (const seed of SEEDS) {
    it(`takers count the log directly, and Ranks reads the same (seed ${seed})`, async () => {
      const { g, c } = await played(seed);
      const w = g.w;
      const log = dispatchLogOf(w, c.id);
      const by = new Map<number, Set<number>>();
      for (const e of log) if (e.kind === "bid" && e.result === "lost" && e.lostTo && e.lostTo.companyId !== c.id) by.set(e.lostTo.companyId, (by.get(e.lostTo.companyId) ?? new Set()).add(e.loadId));
      const ts = takers(w, c);
      expect(new Map(ts.map((t) => [t.companyId, t.n]))).toEqual(new Map([...by].map(([k, v]) => [k, v.size])));
      for (let i = 1; i < ts.length; i++) expect(ts[i - 1]!.n >= ts[i]!.n).toBe(true);
      for (const t of ts) {
        const lately = rivalLately(w, c, w.companies[t.companyId - 1]!)!;
        expect(lately.startsWith(t.n >= 2 ? `Took ${t.n} loads you bid on since ${shortDate(dayOf(t.firstT, w.cfg))}` : "Took a load you bid on")).toBe(true);
      }
    }, 300_000);
  }

  it("never counts the owner's own bids", async () => {
    const { g, c } = await dispatching(9_404, "oo");
    const w = g.w;
    const truck = w.trucksByCompany.get(c.id)![0]!;
    // A hand bid on a load that clears at the next round: the truck is the owner's this round.
    const load = [...w.loads.values()].find((l) => l.status === "open" && l.equipment === truck.trailer && l.origin === truck.hub);
    expect(load).toBeDefined();
    expect(g.act({ type: "place_bid", truckId: truck.id, loadId: load!.id, rate: load!.ceiling }).ok).toBe(true);
    const round = w.round;
    while (w.round === round) g.stepHour();
    const own = dispatchLogOf(w, c.id).filter((e) => "loadId" in e && e.loadId === load!.id);
    expect(own.every((e) => e.kind !== "bid")).toBe(true);
    const r = lastRound(w, c);
    for (const e of [...(r?.won ?? []), ...(r?.lost ?? []), ...(r?.open ?? [])]) expect(e.loadId).not.toBe(load!.id);
    for (const t of takers(w, c)) expect(dispatchLogOf(w, c.id).some((e) => e.kind === "bid" && e.lostTo?.companyId === t.companyId)).toBe(true);
  }, 120_000);
});

describe("the round's toast (roundresult.ts noteRound)", () => {
  it("once a round at a day a minute or slower, never faster, never for wins only, never for a round already past", async () => {
    const { g, c } = await dispatching(9_505, "oo");
    const w = g.w;
    const rival = w.companies.find((x) => x.id !== c.id && x.role === "carrier")!;
    const truckId = w.trucksByCompany.get(c.id)![0]!.id;
    const p = w.net.places.findIndex((x) => x.state !== undefined && x.state !== "");
    const base = { t: w.t, truckId, order: 0, atFloor: false, breakEven: 2, netFd: 100, fromPlace: p, toPlace: p + 1 } as const;
    let id = 910_000;
    const lose = () => {
      w.round += 1;
      logDispatch(w, c, { ...base, round: w.round, kind: "bid", loadId: id++, result: "lost", rate: 3.17, profitFd: 300, lostTo: { companyId: rival.id, rate: 2.65, name: "Ruiz Bros." } } as DispatchLogEntry);
    };
    const win = () => {
      w.round += 1;
      logDispatch(w, c, { ...base, round: w.round, kind: "bid", loadId: id++, result: "won", rate: 3.17, profitFd: 300 } as DispatchLogEntry);
    };
    await withGame(g, () => {
      S.speed = 2;
      // The first look: a round that cleared before the page saw the world is never said.
      lose();
      noteRound(g, false);
      expect(S.toast).toBeNull();
      // A loss to a named carrier: said once, with the line.
      lose();
      noteRound(g, false);
      expect(S.toast?.text).toBe(roundLine(w, lastRound(w, c)!));
      expect(S.toast?.text).toContain("Ruiz Bros. took");
      expect(S.toast?.sub).toBe(`Ruiz Bros. has taken 2 loads you bid on since ${shortDate(dayOf(w.t, w.cfg))}.`);
      S.toast = null;
      noteRound(g, false);
      expect(S.toast).toBeNull();
      // A round of wins only: the line, no toast.
      win();
      noteRound(g, false);
      expect(S.toast).toBeNull();
      expect(roundLine(w, lastRound(w, c)!)).toContain("round: won");
      // Live pace says it too.
      S.speed = 1;
      lose();
      noteRound(g, false);
      expect(S.toast).not.toBeNull();
      S.toast = null;
      // A day in six seconds or faster: silent, and not said later.
      for (const speed of [3, 4]) {
        S.speed = speed;
        lose();
        noteRound(g, false);
        expect(S.toast).toBeNull();
      }
      S.speed = 2;
      noteRound(g, false);
      expect(S.toast).toBeNull();
      // Hidden for less than a round: said on return. Hidden for more: not.
      noteRound(g, true);
      lose();
      noteRound(g, true);
      expect(S.toast).toBeNull();
      noteRound(g, false);
      expect(S.toast).not.toBeNull();
      S.toast = null;
      noteRound(g, true);
      lose();
      noteRound(g, true);
      lose();
      noteRound(g, true);
      noteRound(g, false);
      expect(S.toast).toBeNull();
      // A world not on screen: passed over.
      S.game = null;
      lose();
      noteRound(g, false);
      S.game = g as never;
      noteRound(g, false);
      expect(S.toast).toBeNull();
    });
  }, 120_000);

  it("played: a toast for each round with a loss to a named carrier at a day a minute, none at a day in two seconds", async () => {
    const { g, c } = await dispatching(SEEDS[0]!);
    const w = g.w;
    await withGame(g, () => {
      noteRound(g, false);
      let said = 0;
      let named = 0;
      let fastNamed = 0;
      let seen = w.round;
      const end = w.t + 14 * w.cfg.time.gameMinutesPerDay;
      while (w.t < end) {
        // The round that clears next: every other one at a day a minute, the rest at a day in two seconds.
        S.speed = (w.round + 1) % 2 === 0 ? 2 : 4;
        g.stepHour();
        S.toast = null;
        noteRound(g, false);
        if (S.toast) said++;
        if (w.round === seen) continue;
        seen = w.round;
        const r = lastRound(w, c);
        if (r && r.lost.length > 0) {
          if (S.speed === 2) named++;
          else fastNamed++;
          if (S.speed === 2) expect((S.toast as { text: string } | null)?.text).toBe(roundLine(w, r));
        }
      }
      expect(named).toBeGreaterThan(0);
      expect(said).toBe(named);
      expect(fastNamed).toBeGreaterThan(0);
    });
  }, 300_000);
});

describe("the round's places on the page", () => {
  it("Dispatcher.tsx's one line reads the round line; main.tsx says the round after the hand bids", () => {
    const disp = src("ui", "panels", "Dispatcher.tsx");
    expect(disp).toMatch(/<RoundLast w=\{w\} c=\{c\} lead=\{COCKPIT\.nextRound\(nextRoundHour\(\)\)\} last=\{lastDid\(w, c\) \?\? COCKPIT\.nothingYet\} \/>/);
    const line = src("ui", "RoundLine.tsx");
    expect(line).toContain('class="small displast"');
    expect(line).toMatch(/lastRound\(w, c\)/);
    expect(line).toMatch(/roundLine\(w, r, short\)/);
    const main = src("main.tsx");
    expect(main).toMatch(/ {2}if \(s === S\.game\) settleHandBids\(s\);\n {2}noteRound\(s\);\n/);
    expect(src("page.html")).toMatch(/\/\* wave 9: the round \*\//);
  });

  for (const seed of SEEDS) {
    it(`every line said over 14 days reads clean (seed ${seed})`, async () => {
      const { texts, rounds } = await played(seed);
      expect(texts.length).toBeGreaterThan(0);
      for (const s of texts) {
        expect(s, s).not.toMatch(/undefined|NaN|null|\[object|  | \.|\.\.|, \.|−0\b|\+0\b|·\s*$/);
        expect(s, s).toMatch(/\.$/);
        expect(s, s).not.toMatch(/token|earn|reward|bonus/i);
      }
      for (const x of rounds) {
        if (!x.line || !x.r) continue;
        expect(x.line).toMatch(/^\d\d:00 round: won /);
        if (x.r.lost.length > 0) expect(x.line).toMatch(/\. .+ took .+ → .+ at \d+\.\d\d; your dispatcher bid \d+\.\d\d\.$/);
        else if (x.r.open.length > 0) expect(x.line).toMatch(/No carrier took .+ → .+ at the round\.$/);
        else if (x.r.n === 1) expect(x.line).toMatch(/won .+ → .+ at \d+\.\d\d\/mi, ([+−][\d,]+|no profit)\.$/);
        else expect(x.line).toBe(`${x.line.slice(0, 5)} round: won ${x.r.n} of ${x.r.n}.`);
      }
    }, 300_000);
  }
});

import "./seed.js";
import { describe, expect, it } from "vitest";
import { hubs } from "@lanes/data";
import * as agents from "@lanes/agents";
import * as config from "@lanes/config";
import * as data from "@lanes/data";
import * as engine from "@lanes/engine";
import { decodeWorld, encodeWorld, outsideRefs, type World } from "@lanes/engine";
import * as books from "../src/books.js";
import { booksState, closedMonths, monthReport, notesState, openMonth } from "../src/books.js";
import * as cuts from "../src/cuts.js";
import { cutExtras, localExtras, memoryCuts, restoreCutExtras, CUTS_KEPT, type Cut, type CutExtras, type CutStore } from "../src/cuts.js";
import * as game from "../src/game.js";
import { newWorld, RULESET } from "../src/game.js";
import * as live from "../src/live.js";
import { LiveWorld, MS_PER_GAME_HOUR, type WorldMeta } from "../src/live.js";
import * as trucknos from "../src/trucknos.js";
import { truckNumber } from "../src/trucknos.js";
import { MemoryDb } from "../src/memdb.js";
import { frontPage } from "../src/news.js";
import { returnFor, saveVisit } from "../src/returncard.js";
import { awaySpec, filmOf, weekSpec } from "../src/replay.js";
// Every module that keeps a note or adds an hour hook, as the page loads them all (notes.test.ts lists them).
import * as brokerdesk from "../src/brokerdesk.js";
import * as limitsui from "../src/limitsui.js";
import * as nexttruck from "../src/nexttruck.js";
import * as payday from "../src/payday.js";
import * as radio from "../src/radio.js";
import * as records from "../src/records.js";
import * as replay from "../src/replay.js";
import * as rivals from "../src/rivals.js";
import * as truckmiles from "../src/truckmiles.js";

/**
 * The checkpoint's step 2a (cuts.ts): a page starts its replay from this browser's own newest local cut whose records
 * still match the store's, and computes the same world as a page replaying from the seed. A late record before a cut
 * sends a page to an older cut (never drops it); another replay build's cut is never used.
 */
const MIN = MS_PER_GAME_HOUR / 60;
const DAY = 24 * 60;
const starters = hubs.filter((h) => h.isStarter).map((h) => h.id);
const pause = () => new Promise((r) => setTimeout(r, 5));
/** The world and what a cut carries beside it (the bots' state, the month books, the truck numbers). */
const enc = (w: World) => encodeWorld(w, cutExtras(w));
/** And what this browser's own copy carries besides: the page's notes (books.ts keepNote). */
const all = (w: World) => encodeWorld(w, localExtras(w));
/** A cut's world as the shared checkpoint has it: cutExtras alone, no notes. */
const sharedText = (text: string) => {
  const fresh = newWorld(4242);
  const { w, extras } = decodeWorld(text, { cfg: fresh.cfg, net: fresh.net, feeds: fresh.feeds });
  restoreCutExtras(w, extras as CutExtras);
  return enc(w);
};

/** A world two players run for `days` game days, one page of theirs keeping local cuts in `store`. */
async function played(days: number) {
  let clock = 6 * MS_PER_GAME_HOUR;
  const now = () => clock;
  const db = new MemoryDb(now);
  const meta: WorldMeta = { v: 1, seed: 4242, epochMs: 0, msPerGameHour: MS_PER_GAME_HOUR, ruleset: RULESET };
  const store = memoryCuts();
  const a = await LiveWorld.open(db, meta, "alice", { now, holder: "a", cuts: store, manualRenewal: true });
  const b = await LiveWorld.open(db, meta, "bob", { now, holder: "b", manualRenewal: true });
  await a.rebuild();
  await b.rebuild();
  await a.submit({ type: "join", name: "Alice Haul", hub: starters[0]! });
  await b.submit({ type: "join", name: "Bob Freight", hub: starters[1]! });
  for (let h = 1; h <= days * 24; h++) {
    clock += 60 * MIN;
    await pause();
    a.advance(1e9);
    b.advance(1e9);
    if (h % 17 === 0) await (h % 2 ? a : b).submit({ type: "wait" });

  }
  await pause();
  const at = () => clock;
  const step = async (hours: number, ...pages: LiveWorld[]) => {
    for (let h = 0; h < hours; h++) {
      clock += 60 * MIN;
      await pause();
      for (const p of pages) p.advance(1e9);
    }
  };
  return { db, meta, now, store, a, b, at, step };
}

describe("local cuts (the checkpoint's step 2a)", () => {
  it("a page starts from the newest cut and computes the same world as a page from the seed, then keeps in step", async () => {
    const { db, meta, now, store, a, b, at, step } = await played(3);
    expect(store.cuts.size).toBeGreaterThan(0);
    expect(store.cuts.size).toBeLessThanOrEqual(CUTS_KEPT);
    // Nothing in the world is an object a module holds (game.ts's default orders were, for a joined company).
    expect(outsideRefs(a.w, [agents, config, data, engine, books, cuts, game, live, trucknos, a.w.cfg, a.w.net, a.w.feeds])).toEqual([]);
    const newest = Math.max(...[...store.cuts.values()].map((c) => c.t));
    expect(newest % DAY).toBe(0);
    expect(newest).toBeLessThanOrEqual(at() / MIN);
    // Alice's page again (a reload, another tab): from her page's newest cut.
    const fromCut = await LiveWorld.open(db, meta, "alice", { now, holder: "a2", cuts: store, manualRenewal: true });
    await fromCut.rebuild();
    expect(fromCut.startedFrom).toBe(newest);
    const fromSeed = await LiveWorld.open(db, meta, "dave", { now, holder: "d", manualRenewal: true });
    await fromSeed.rebuild();
    expect(fromSeed.startedFrom).toBeNull();
    for (const p of [a, b, fromCut, fromSeed]) p.advance(1e9);
    expect(enc(fromCut.w)).toBe(enc(fromSeed.w));
    expect(enc(a.w)).toBe(enc(fromSeed.w));
    // The page's notes came with the cut, and are what a page from the seed has made of the same hours.
    expect(notesState(fromCut.w).map(([k]) => k)).toEqual(expect.arrayContaining(["nexttruck", "records", "replay", "rivals", "truckmiles"]));
    // Nothing in a note is an object a module, the config or the network holds: a copy would hold a copy of it.
    const modules = [agents, config, data, engine, books, cuts, game, live, trucknos, brokerdesk, limitsui, nexttruck, payday, radio, records, replay, rivals, truckmiles];
    expect(outsideRefs({ notes: notesState(a.w) } as unknown as World, [...modules, a.w.cfg, a.w.net, a.w.feeds])).toEqual([]);
    expect(all(fromCut.w)).toBe(all(fromSeed.w));
    expect(all(a.w)).toBe(all(fromSeed.w));
    // The page's own records came with it: the players' month books, and their trucks' numbers.
    const alice = fromCut.w.companies.find((c) => c.name === "Alice Haul")!;
    expect(booksState(fromCut.w)!.byCompany.get(alice.id)).toBeDefined();
    const truck = fromCut.w.trucksByCompany.get(alice.id)![0]!;
    expect(truckNumber(fromCut.w, truck)).toBe(truckNumber(fromSeed.w, fromSeed.w.trucks[truck.id - 1]!));
    expect(truckNumber(fromCut.w, truck)).toBeGreaterThan(0);
    // A day on, with an order on the way (from Alice's newest tab, now her writer): still one world.
    await fromCut.submit({ type: "wait" });
    await step(24, a, b, fromCut, fromSeed);
    expect(all(fromCut.w)).toBe(all(fromSeed.w));
    expect(enc(b.w)).toBe(enc(fromSeed.w));
  }, 240_000);

  it("a late record before the newest cut: that cut is passed over for an older one, and the world agrees with the seed's", async () => {
    const { db, meta, now, store, at } = await played(3);
    const cuts = [...store.cuts.values()].sort((x, y) => y.t - x.t);
    expect(cuts.length).toBeGreaterThanOrEqual(2);
    const [newest, older] = cuts as [Cut, Cut];
    // Another player's order, stamped between the two cuts, turns up late (a held write, a forged stamp).
    await db.doc("players/erin").set({ v: 1, acts: [{ s: 0, at: newest.t - 60, a: { type: "join", name: "Erin Late", hub: starters[2]!, look: "m" } }], archived: 0 });
    await pause();
    const fromCut = await LiveWorld.open(db, meta, "alice", { now, holder: "a2", cuts: store, manualRenewal: true });
    await fromCut.rebuild();
    expect(fromCut.startedFrom).toBe(older.t);
    const fromSeed = await LiveWorld.open(db, meta, "dave", { now, holder: "d", manualRenewal: true });
    await fromSeed.rebuild();
    fromCut.advance(1e9);
    fromSeed.advance(1e9);
    expect(all(fromCut.w)).toBe(all(fromSeed.w));
    expect(fromCut.w.companies.some((c) => c.name === "Erin Late")).toBe(true); // applied, never dropped
    expect(at()).toBeGreaterThan(0);
  }, 240_000);

  it("a cut from another replay or notes build, another world, another viewer's page or one without notes is never used; a store that throws opens from the seed", async () => {
    const { db, meta, now, store } = await played(2);
    expect(store.cuts.size).toBeGreaterThan(0);
    const altered = (f: (c: Cut) => Cut) => {
      const s = memoryCuts();
      for (const c of store.cuts.values()) {
        const d = f({ ...c });
        s.cuts.set(d.key, d);
      }
      return s;
    };
    const opened = async (uid: string, cuts: CutStore) => {
      const p = await LiveWorld.open(db, meta, uid, { now, holder: `${uid}-2`, cuts, manualRenewal: true });
      await p.rebuild();
      return p;
    };
    // Alice's own cuts, as they are: used.
    expect((await opened("alice", store)).startedFrom).not.toBeNull();
    expect((await opened("alice", altered((c) => ({ ...c, build: "another-build" })))).startedFrom).toBeNull();
    expect((await opened("alice", altered((c) => ({ ...c, notes: "another-build" })))).startedFrom).toBeNull();
    expect((await opened("alice", altered((c) => ({ ...c, world: "1:0:another" })))).startedFrom).toBeNull();
    // A cut an older page wrote (no notes), and one whose text has none: the seed.
    expect((await opened("alice", altered(({ notes: _n, ...c }) => c))).startedFrom).toBeNull();
    expect((await opened("alice", altered((c) => ({ ...c, text: sharedText(c.text) })))).startedFrom).toBeNull();
    // Another player's page never starts from Alice's cuts: the notes are her page's.
    expect((await opened("carol", store)).startedFrom).toBeNull();
    // No storage at all: the seed, and the same world.
    const broken: CutStore = { list: () => Promise.reject(new Error("no storage")), get: () => Promise.reject(new Error("no storage")), put: () => Promise.reject(new Error("full")), delete: () => Promise.reject(new Error("no storage")) };
    const p = await opened("alice", broken);
    expect(p.startedFrom).toBeNull();
    const q = await opened("erin", memoryCuts());
    p.advance(1e9);
    q.advance(1e9);
    expect(all(p.w)).toBe(all(q.w));
  }, 240_000);

  it("a player away two days: the same world, notes, welcome-back card, film, month books and news from her page's cut as from the seed", async () => {
    // A browser's storage for the visit the welcome-back card reads (node has none without a file).
    const had = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    const m = new Map<string, string>();
    Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } });
    try {
      const { db, meta, now, store, a, b, at, step } = await played(3);
      const alice = a.w.companies.find((c) => c.name === "Alice Haul")!;
      // She leaves mid-afternoon; Bob plays on for two days.
      await step(9, a, b);
      saveVisit(a.w, alice);
      await step(48, b);
      await b.submit({ type: "wait" });
      await step(3, b);
      const fromCut = await LiveWorld.open(db, meta, "alice", { now, holder: "a2", cuts: store, manualRenewal: true });
      await fromCut.rebuild();
      expect(fromCut.startedFrom).not.toBeNull();
      expect(fromCut.startedFrom!).toBeLessThan(at() / MIN - 2 * DAY);
      const fromSeed = await LiveWorld.open(db, meta, "alice", { now, holder: "a3", manualRenewal: true });
      await fromSeed.rebuild();
      expect(fromSeed.startedFrom).toBeNull();
      for (const p of [fromCut, fromSeed]) p.advance(1e9);
      expect(all(fromCut.w)).toBe(all(fromSeed.w));
      const views = (w: World) => {
        const c = w.companies[alice.id - 1]!;
        const away = returnFor(w, c, true, 0);
        const spec = away ? awaySpec(away) : null;
        return JSON.stringify({
          away,
          film: filmOf(w, c, spec ?? weekSpec(w, c)),
          week: filmOf(w, c, weekSpec(w, c)),
          books: { open: openMonth(w, c), closed: closedMonths(w, c).map(monthReport) },
          news: frontPage(w),
        });
      };
      const seen = JSON.parse(views(fromCut.w)) as { away: { e?: { awayMin: number } } | null; film: { trucks: unknown[] }; news: unknown };
      expect(seen.away?.e?.awayMin).toBeGreaterThanOrEqual(2 * DAY);
      expect(seen.film.trucks.length).toBeGreaterThan(0);
      expect(seen.news).not.toBeNull();
      expect(views(fromCut.w)).toBe(views(fromSeed.w));
    } finally {
      if (had) Object.defineProperty(globalThis, "localStorage", had);
      else delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  }, 240_000);
});

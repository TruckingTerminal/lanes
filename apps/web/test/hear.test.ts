import "./seed.js";
import { askOf, payFloor, poolOf, type World } from "@lanes/engine";
import { hubs } from "@lanes/data";
import { afterEach, describe, expect, it } from "vitest";
import { notesState, openMonth } from "../src/books.js";
import { cutExtras, memoryCuts } from "../src/cuts.js";
import { PLAYER_DISPATCHER_ORDERS, RULESET, TestGame, type TestLog } from "../src/game.js";
import { hearRecords } from "../src/hear.js";
import { LiveWorld, MS_PER_GAME_HOUR, type WorldMeta } from "../src/live.js";
import { MemoryDb } from "../src/memdb.js";
import { lastLoads, lastSettled, loadsBetween } from "../src/payday.js";
import { personLog } from "../src/people.js";
import { startFor, takeCopy, writeCopy } from "../src/testcuts.js";
import { WAYS } from "../../../packages/engine/test/freight-ways.js";
import { setPageLevers } from "./gamerun.js";

/**
 * What the page keeps from events (hear.ts): each driver's loads, the month's split by who booked, each load's Profit and
 * the last settlement. A page that played the hours, one that replayed them and one opened from a copy partway hold the
 * same, whichever company was in view, and whether or not anyone was watching.
 */
/** The records as text: the page's notes and the month books (the split by who booked is the books'). */
const kept = (w: World): string =>
  JSON.stringify([notesState(w), cutExtras(w).books], (_k, v: unknown) => (v instanceof Map ? { map: [...v] } : v instanceof Set ? { set: [...v] } : v));
const loadsOf = (w: World, companyId: number): number => (w.staffByCompany.get(companyId) ?? []).filter((s) => s.kind === "driver").reduce((n, s) => n + (personLog(w, s)?.loads ?? 0), 0);

describe.each(WAYS)("the records kept from events (hear.ts), %s", (_, way) => {
  // The page's own config, which each world and each restore here reads, with its freight placed this way.
  let back: (() => void) | null = null;
  const place = () => (back = setPageLevers(way));
  afterEach(() => {
    back?.();
    back = null;
  });
  it("a test world restored from the first day, or from a copy, holds what the page that played it holds, the brokerage in view or not", async () => {
    place();
    const g = await TestGame.create(undefined, undefined, 77);
    const c = g.join("Heard Freight", "fleet", "DAL")!;
    const t2 = g.w.trucksByCompany.get(c.id)!.find((x) => !x.driverId)!;
    const s = poolOf(g.w, "driver")[0]!;
    expect(g.act({ type: "offer_staff", staffId: s.id, pay: Math.max(askOf(g.w, c, s), payFloor(g.w, s)) * 1.1, truckId: t2.id }).ok).toBe(true);
    g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS });
    g.onEvent((e) => hearRecords(g.w, e));
    const store = memoryCuts();
    for (let h = 0; h < 16 * 24; h++) {
      g.stepHour();
      // Looking at the other desk for some days changes what is on screen, never what is kept.
      if (h === 5 * 24) g.inView = "brokerage";
      if (h === 9 * 24) g.inView = "carrier";
      if (h === 8 * 24 + 7) await writeCopy(store, takeCopy(g)!);
    }
    expect(c.delivered).toBeGreaterThan(5);
    // Every load the company delivered is against a driver, in the month's split and in the list.
    expect(loadsOf(g.w, c.id)).toBe(c.delivered);
    expect(loadsBetween(g.w, c.id, 0, 1e6).length).toBe(c.delivered);
    const split = openMonth(g.w, c)?.delivered;
    if (split && c.lastMonth === undefined) expect(split.dispatcher.loads + split.owner.loads).toBe(c.delivered);
    const last = lastLoads(g.w, c.id, 1)[0]!;
    expect(lastSettled(g.w, c)).toMatchObject({ from: last.from, to: last.to, day: last.day });
    expect(last.grossFd).toBeGreaterThan(0);
    const log = JSON.parse(JSON.stringify(g.log)) as TestLog;
    const fromFirst = await TestGame.restore(JSON.parse(JSON.stringify(log)) as TestLog, undefined, null, hearRecords);
    expect(kept(fromFirst.w)).toBe(kept(g.w));
    const from = await startFor(store, log);
    expect(from).not.toBeNull();
    const fromCopy = await TestGame.restore(log, undefined, from, hearRecords);
    expect(kept(fromCopy.w)).toBe(kept(g.w));
  }, 240_000);

  it("the live page: a company that worked while its page was closed has every load in its records, from the first day or from a copy", async () => {
    place();
    let clock = 6 * MS_PER_GAME_HOUR;
    const now = () => clock;
    const db = new MemoryDb(now);
    const meta: WorldMeta = { v: 1, seed: 4242, epochMs: 0, msPerGameHour: MS_PER_GAME_HOUR, ruleset: RULESET };
    const pause = () => new Promise((r) => setTimeout(r, 2));
    const open = async (uid: string, holder: string, cuts?: ReturnType<typeof memoryCuts>) => {
      const lw = await LiveWorld.open(db, meta, uid, { now, holder, ...(cuts ? { cuts } : {}), manualRenewal: true });
      lw.onEvent((e) => hearRecords(lw.w, e));
      lw.onReplayed = hearRecords;
      await lw.rebuild();
      return lw;
    };
    const store = memoryCuts();
    const a = await open("alice", "a", store);
    const b = await open("bob", "b");
    await a.submit({ type: "join", name: "Alice Haul", hub: hubs.filter((h) => h.isStarter)[0]!.id });
    const step = async (hours: number, ...pages: LiveWorld[]) => {
      for (let h = 0; h < hours; h++) {
        clock += MS_PER_GAME_HOUR;
        await pause();
        for (const p of pages) p.advance(1e9);
      }
    };
    await step(2, a, b);
    // The first load by hand, at Book now; the dispatcher from there.
    const truck = a.w.trucksByCompany.get(a.player!.id)![0]!;
    const open1 = [...a.w.loads.values()].filter((l) => l.status === "open" && l.origin === truck.hub && l.equipment === truck.trailer);
    expect(open1.length).toBeGreaterThan(0);
    await a.submit({ type: "book_load", truckId: truck.id, loadId: open1[0]!.id });
    await step(1, a, b);
    await a.submit({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS });
    await step(3 * 24, a, b);
    // Alice closes her page for eight days (twelve with every city open, where a new company finds its loads slower); Bob's stays open and hears every hour.
    a.close();
    await step((way["freight.localFreight.enabled"] ? 12 : 8) * 24 + 5, b);
    const again = await open("alice", "a2", store);
    expect(again.startedFrom).not.toBeNull();
    const first = await open("dave", "d");
    expect(first.startedFrom).toBeNull();
    b.advance(1e9);
    const co = again.w.companies.find((x) => x.name === "Alice Haul")!;
    expect(co.delivered).toBeGreaterThan(3);
    expect(loadsOf(again.w, co.id)).toBe(co.delivered);
    expect(kept(again.w)).toBe(kept(b.w));
    expect(kept(first.w)).toBe(kept(b.w));
  }, 240_000);
});

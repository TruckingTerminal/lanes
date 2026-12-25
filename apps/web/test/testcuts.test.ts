import "./seed.js";
import { askOf, decodeWorld, encodeWorld, offeredContracts, payFloor, poolOf, type Action, type World } from "@lanes/engine";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { notesState } from "../src/books.js";
import { cutExtras, localExtras, memoryCuts, restoreCutExtras, type Cut, type CutStore, type LocalExtras } from "../src/cuts.js";
import { GAME_CONFIG, newWorld, PLAYER_DISPATCHER_ORDERS, TestGame, type TestLog } from "../src/game.js";
import { setPageLiveBefore } from "./gamerun.js";
import { logIdentity, startFor, takeCopy, TEST_COPIES_KEPT, writeCopy } from "../src/testcuts.js";
// Every module that keeps a note or adds an hour hook, as the page loads them all (notes.test.ts lists them).
import "../src/bidrail.js";
import "../src/brokerdesk.js";
import "../src/limitsui.js";
import "../src/nexttruck.js";
import "../src/payday.js";
import "../src/people.js";
import "../src/radio.js";
import "../src/records.js";
import "../src/replay.js";
import "../src/rivals.js";
import "../src/truckmiles.js";

/**
 * A test world's copies of itself (testcuts.ts): a restore from a copy holds exactly the world, the page's notes and the
 * game's own log and pointers that a restore from the first day holds, and keeps doing so as the clock runs; a copy whose
 * orders aren't the saved log's first ones, of another build or another world, or that can't be read is never used.
 */
const DAY = 24 * 60;
/** The world and everything a browser's own copy keeps beside it: the bots, the books, the truck numbers and the notes. */
const all = (w: World) => encodeWorld(w, localExtras(w));
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const pointers = (g: TestGame) => ({ carrier: g.carrier?.id, brokerage: g.brokerage?.id ?? null, player: g.player?.id, inView: g.inView, refused: g.refusedOnRestore, log: JSON.stringify(g.log) });
const stepDays = (g: TestGame, days: number) => {
  for (let h = 0; h < days * 24; h++) g.stepHour();
};

// The live set as it ran before 2026-12-25 (gamerun.ts), in the page's own config, which every world and restore here reads:
// on its loads the first open load at an idle truck's hub, which the world below bids on, is within reach of a hand bid.
const backToLive = setPageLiveBefore();
// The test's own reach for a full history in a few game days: cash for a second truck and a brokerage, the brokerage open
// from the first day and contracts offered without a sales rep. Read alike by the world played and every restore.
const cfg = GAME_CONFIG as unknown as { company: { startingGrantFd: number }; unlockLadder: { layers: { brokerage: { afterDays: number } } }; contracts: { direct: { enabled: boolean } } };
const was = { grant: cfg.company.startingGrantFd, brokerage: cfg.unlockLadder.layers.brokerage.afterDays, direct: cfg.contracts.direct.enabled };

let played: TestGame;
let log: TestLog;
/** Copies of the world played, at three ages, none of them at midnight, and the shared checkpoint's text at the same moments. */
const copies: { t: number; n: number; cut: Cut; shared: string }[] = [];
const store = memoryCuts();
let fromSeed: TestGame;

beforeAll(async () => {
  cfg.company.startingGrantFd = 400_000;
  cfg.unlockLadder.layers.brokerage.afterDays = 0;
  cfg.contracts.direct.enabled = false;
  const g = await TestGame.create(undefined, undefined, 4242);
  const c = g.join("Full History", "fleet", "DAL")!;
  const ok = (a: Action, as?: "brokerage" | "carrier") => expect(g.act(a, as)).toEqual({ ok: true });
  const t2 = g.w.trucksByCompany.get(c.id)!.find((x) => !x.driverId)!;
  const s = poolOf(g.w, "driver")[0]!;
  ok({ type: "offer_staff", staffId: s.id, pay: Math.max(askOf(g.w, c, s), payFloor(g.w, s)), truckId: t2.id });
  ok({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS });
  ok({ type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false, finance: true });
  expect(g.w.purchaseLoans.filter((l) => l.borrowerId === c.id)).toHaveLength(1);
  ok({ type: "form_brokerage", name: "History Brokers", capitalFd: g.w.cfg.token.staking.roles.broker + g.w.cfg.permits.brokerLicenseRenewalFd + 15_000 }, "carrier");
  expect(g.brokerage).not.toBeNull();
  let bid = false;
  let contract = false;
  for (let h = 0; h < 13 * 24; h++) {
    g.stepHour();
    if (!bid) {
      for (const tr of g.w.trucksByCompany.get(c.id)!) {
        const l = tr.status === "idle" && tr.driverId ? [...g.w.loads.values()].find((x) => x.status === "open" && x.origin === tr.hub && x.equipment === tr.trailer) : undefined;
        if (l && !bid) {
          ok({ type: "place_bid", truckId: tr.id, loadId: l.id, rate: l.bookNow });
          bid = true;
        }
      }
    }
    const k = contract ? undefined : offeredContracts(g.w, c.id)[0];
    if (k) {
      ok({ type: "accept_contract", contractId: k.id });
      contract = true;
    }
    // The broker's desk in view for a while, its orders given as the brokerage's.
    if (h === 4 * 24 + 9) g.inView = "brokerage";
    if (h === 4 * 24 + 10) ok({ type: "wait" });
    if (h === 6 * 24 + 2) g.inView = "carrier";
    // Copies at three ages, at hours that aren't midnight; at 7 days 14:00 with an order already given that hour.
    if (h === 7 * 24 + 14) ok({ type: "wait" });
    if (h === 3 * 24 + 5 || h === 7 * 24 + 14 || h === 10 * 24 + 21) {
      const shared = encodeWorld(g.w, cutExtras(g.w));
      const taken = takeCopy(g)!;
      expect(taken).not.toBeNull();
      await writeCopy(store, taken);
      const cut = (await store.get(taken.head.key))!;
      copies.push({ t: g.w.t, n: g.log.acts.length, cut, shared });
    }
    if (h === 9 * 24 + 3) ok({ type: "wait" });
    // An order in the hour after the last copy, stamped at its minute.
    if (h === 10 * 24 + 21) ok({ type: "wait" });
  }
  expect(bid && contract).toBe(true);
  expect(g.halfDone).toBe(false);
  played = g;
  log = clone(g.log);
  fromSeed = await TestGame.restore(clone(log));
}, 600_000);

afterAll(() => {
  cfg.company.startingGrantFd = was.grant;
  cfg.unlockLadder.layers.brokerage.afterDays = was.brokerage;
  cfg.contracts.direct.enabled = was.direct;
  backToLive();
});

/** A restore of `l` from where startFor says, in `s`. */
async function restored(l: TestLog, s: CutStore = store) {
  const from = await startFor(s, clone(l));
  return { from, g: await TestGame.restore(clone(l), undefined, from) };
}

describe("a test world's copies (testcuts.ts)", () => {
  it("a restore from each copy holds the world, the notes, the log and the pointers of a restore from the first day, then four days on", async () => {
    expect(copies).toHaveLength(3);
    for (const x of copies) expect(x.t % DAY).not.toBe(0);
    // The world played is the log's own (nothing in it a replay wouldn't make).
    expect(all(played.w)).toBe(all(fromSeed.w));
    expect(notesState(fromSeed.w).map(([k]) => k)).toEqual(expect.arrayContaining(["brokerdesk", "nexttruck", "records", "replay", "truckmiles"]));
    const later: TestGame[] = [];
    for (const x of copies) {
      // The copy alone in a store of its own: a restore from it, whichever is newest.
      const own = memoryCuts();
      own.cuts.set(x.cut.key, x.cut);
      const { from, g } = await restored(log, own);
      expect(from?.t).toBe(x.t);
      expect(from?.n).toBe(x.n);
      expect(all(g.w)).toBe(all(fromSeed.w));
      expect(pointers(g)).toEqual(pointers(fromSeed));
      later.push(g);
    }
    stepDays(fromSeed, 4);
    for (const g of later) {
      stepDays(g, 4);
      expect(all(g.w)).toBe(all(fromSeed.w));
      expect(pointers(g)).toEqual(pointers(fromSeed));
    }
  }, 600_000);

  it("the shared checkpoint's text is the world's with cutExtras alone, the same from a copy as from the world it was taken of", () => {
    for (const x of copies) {
      const fresh = newWorld(log.seed);
      const { w, extras } = decodeWorld(x.cut.text, { cfg: fresh.cfg, net: fresh.net, feeds: fresh.feeds });
      expect(Object.keys(extras as object).sort()).toEqual(["books", "bots", "notes", "trucks"]);
      restoreCutExtras(w, extras as LocalExtras);
      expect(encodeWorld(w, cutExtras(w))).toBe(x.shared);
      expect(Object.keys(cutExtras(w)).sort()).toEqual(["books", "bots", "trucks"]);
      expect(x.shared.length).toBeLessThan(x.cut.text.length);
    }
  });

  it("takes the newest copy that holds, keeps a few per world, and never one whose orders aren't the log's first ones", async () => {
    const [c1, c2, c3] = copies as [(typeof copies)[0], (typeof copies)[0], (typeof copies)[0]];
    expect((await store.list("test")).length).toBe(Math.min(3, TEST_COPIES_KEPT));
    expect((await startFor(store, clone(log)))?.t).toBe(c3.t);
    // An order changed between the second copy and the third: the second.
    const changed = clone(log);
    const i = changed.acts.findIndex((a, k) => k >= c2.n && k < c3.n);
    expect(i).toBeGreaterThanOrEqual(0);
    changed.acts[i] = [changed.acts[i]![0], { type: "wait" }];
    if (JSON.stringify(changed.acts[i]) === JSON.stringify(log.acts[i])) changed.acts[i] = [changed.acts[i]![0], { type: "set_auto_staff", on: false }];
    expect((await startFor(store, changed))?.t).toBe(c2.t);
    // One removed before the first copy: none; one before the third: the second.
    const removed = clone(log);
    removed.acts.splice(0, 1);
    expect(await startFor(store, removed)).toBeNull();
    const removed3 = clone(log);
    removed3.acts.splice(c3.n - 1, 1);
    expect((await startFor(store, removed3))?.t).toBe(c2.t);
    // One added before a copy's minute, after its orders: that copy is passed over.
    const added = clone(log);
    added.acts.splice(c3.n, 0, [c3.t - 60, { type: "wait" }]);
    expect((await startFor(store, added))?.t).toBe(c2.t);
    const added1 = clone(log);
    added1.acts.splice(0, 0, [c1.t - 60, { type: "wait" }]);
    expect(await startFor(store, added1)).toBeNull();
    // A log behind a copy (its save failed): the copy isn't used.
    const behind = clone(log);
    behind.t = c3.t - 60;
    behind.acts = behind.acts.filter((a) => a[0] <= behind.t);
    expect((await startFor(store, behind))?.t).toBe(c2.t);
    // And a restore from the copy chosen for a changed log is the restore of that log from the first day.
    const a = await restored(changed);
    const b = await TestGame.restore(clone(changed));
    expect(all(a.g.w)).toBe(all(b.w));
    expect(pointers(a.g)).toEqual(pointers(b));
  }, 600_000);

  it("never a copy of another build, another world, or one that can't be read; a store that throws opens from the first day", async () => {
    const with_ = (f: (c: Cut) => Cut | null) => {
      const s = memoryCuts();
      for (const c of store.cuts.values()) {
        const d = f(clone(c));
        if (d) s.cuts.set(d.key, d);
      }
      return s;
    };
    expect(await startFor(with_((c) => ({ ...c, build: "another" })), clone(log))).toBeNull();
    expect(await startFor(with_((c) => ({ ...c, notes: "another" })), clone(log))).toBeNull();
    expect(await startFor(with_((c) => ({ ...c, notes: undefined })), clone(log))).toBeNull();
    expect(await startFor(with_((c) => ({ ...c, game: undefined })), clone(log))).toBeNull();
    for (const other of [{ seed: log.seed + 1 }, { name: "Another Name" }, { hub: "LAX" }, { look: "f" as const }, { warm: (log.warm ?? 0) + 1 }]) expect(await startFor(store, { ...clone(log), ...other })).toBeNull();
    expect(logIdentity(log)).toBe(logIdentity({ ...clone(log), look: log.look ?? "m" }));
    // A body that can't be read, or reads as another minute: the next older copy.
    const newest = Math.max(...copies.map((x) => x.t));
    expect((await startFor(with_((c) => (c.t === newest ? { ...c, text: c.text.slice(0, 1000) } : c)), clone(log)))?.t).toBe(copies[1]!.t);
    expect((await startFor(with_((c) => (c.t === newest ? { ...c, text: "{}" } : c)), clone(log)))?.t).toBe(copies[1]!.t);
    expect((await startFor(with_((c) => (c.t === newest ? { ...c, digest: "0".repeat(64) } : c)), clone(log)))?.t).toBe(copies[1]!.t);
    // A body without the notes (the shared checkpoint's text): passed over too.
    expect((await startFor(with_((c) => (c.t === newest ? { ...c, text: copies[2]!.shared } : c)), clone(log)))?.t).toBe(copies[1]!.t);
    // A store that throws (no storage, a private window, a full disk): the first day, and writing a copy fails quietly to its caller.
    const broken: CutStore = { list: () => Promise.reject(new Error("no storage")), get: () => Promise.reject(new Error("no storage")), put: () => Promise.reject(new Error("full")), delete: () => Promise.reject(new Error("no storage")) };
    expect(await startFor(broken, clone(log))).toBeNull();
    const half: CutStore = { ...store, get: () => Promise.reject(new Error("no storage")) };
    expect(await startFor(half, clone(log))).toBeNull();
    await expect(writeCopy(broken, takeCopy(played)!)).rejects.toThrow();
    // A world in which an order threw partway holds what the log doesn't: no copy of it.
    const g = await TestGame.restore(clone(log), undefined, await startFor(store, clone(log)));
    expect(takeCopy(g)).not.toBeNull();
    expect(() => g.act(null as unknown as Action)).toThrow();
    expect(g.halfDone).toBe(true);
    expect(takeCopy(g)).toBeNull();
  }, 600_000);

  it("orders the engine refuses in play leave the world as it was but for its own count of them, so the copies go on", async () => {
    const g = await TestGame.restore(clone(log), undefined, await startFor(store, clone(log)));
    const w = g.w;
    const c = g.carrier!;
    const mine = w.trucksByCompany.get(c.id)![0]!;
    const other = [...w.trucksByCompany].find(([id, list]) => id !== c.id && list.length > 0)![1][0]!;
    const open = [...w.loads.values()].find((l) => l.status === "open")!;
    const driver = poolOf(w, "driver")[0]!;
    const refused: [Action, ("brokerage" | "carrier")?][] = [
      [{ type: "accept_contract", contractId: 999_999 }],
      [{ type: "place_bid", truckId: mine.id, loadId: open.id, rate: 99 }],
      [{ type: "book_load", truckId: other.id, loadId: open.id }],
      [{ type: "offer_staff", staffId: driver.id, pay: 0.02, truckId: mine.id }],
      [{ type: "assign_driver", staffId: driver.id, truckId: other.id }],
      [{ type: "borrow", truckId: other.id, amountFd: 1_000 }],
      [{ type: "deposit_finance", amountFd: 1e9 }],
      [{ type: "stake_fd", fd: 1e9 }],
      [{ type: "buy_listing", listingId: 999_999 }],
      [{ type: "tender_own", loadId: open.id, rate: 99 }, "brokerage"],
      [{ type: "transfer_capital", fd: 1e9 }, "brokerage"],
    ];
    const n = g.log.acts.length;
    for (const [a, as] of refused) {
      const count = clone(w.brokerageLog?.refused ?? {});
      const before = all(w);
      expect(g.act(a, as).ok, a.type).toBe(false);
      // The brokerage's own count of refusals is the one thing that may move; nothing reads it back into the game.
      if (w.brokerageLog) w.brokerageLog.refused = count;
      expect(all(w), a.type).toBe(before);
    }
    expect(g.log.acts.length).toBe(n);
    // A copy taken after them opens the world as it was played.
    const s = memoryCuts();
    await writeCopy(s, takeCopy(g)!);
    const again = await restored(clone(g.log), s);
    expect(again.from?.n).toBe(n);
    expect(all(again.g.w)).toBe(all(w));
  }, 600_000);

  it("orders a restore refused stay in the log and in the count, from a copy as from the first day", async () => {
    // A log with an order the world refuses, before the first copy's minute: a restore refuses it, keeps it and counts it.
    const odd = clone(log);
    odd.acts.splice(1, 0, [odd.acts[1]![0], { type: "accept_contract", contractId: 999_999 }]);
    const r = await TestGame.restore(clone(odd));
    expect(r.refusedOnRestore).toBe(1);
    // A copy of that restore, then a day more with an order: the next restore starts from it and counts the same.
    const s = memoryCuts();
    await writeCopy(s, takeCopy(r)!);
    stepDays(r, 1);
    expect(r.act({ type: "wait" }).ok).toBe(true);
    stepDays(r, 1);
    const next = clone(r.log);
    const a = await restored(next, s);
    expect(a.from?.refused).toBe(1);
    const b = await TestGame.restore(clone(next));
    expect(b.refusedOnRestore).toBe(1);
    expect(all(a.g.w)).toBe(all(b.w));
    expect(pointers(a.g)).toEqual(pointers(b));
  }, 600_000);
});

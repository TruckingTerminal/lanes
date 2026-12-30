import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { companyAccount, hubMiles, hubOpen, type Load, type StandingOrder, type Truck, type World } from "@lanes/engine";
import { PLAYER_DISPATCHER_ORDERS, RULESET } from "../../web/src/game.js";
import { MS_PER_GAME_HOUR, type LiveAction } from "../../web/src/live.js";
import type { Applied, Replica } from "../../web/src/shared/replica.js";
import { cutName, type CutRef, type DayMark, type Entry, type OrderReply, type PlayerId, type WorldInfo } from "../../web/src/shared/wire.js";
import { StoreError, type OrderMeta, type StoreFault, type WorldStore } from "../src/store/types.js";

/**
 * What the server's tests and its tools share: a clock that stands still until it is moved, a small world, players who
 * give orders by a script, and the checks every store has to pass. It doesn't import the test runner, so a tool can use it.
 */

// --- The clock ------------------------------------------------------------------------------------------------------------

/** The commits in a database's write-ahead log since it last began: each ends with a page that names the database's size. */
export function commits(path: string): number {
  const wal = readFileSync(`${path}-wal`);
  const page = wal.readUInt32BE(8);
  let n = 0;
  for (let at = 32; at + 24 + page <= wal.length; at += 24 + page) if (wal.readUInt32BE(at + 4) > 0 && wal.compare(wal, 16, 24, at + 8, at + 16) === 0) n++;
  return n;
}

export interface FakeClock {
  readonly now: () => number;
  /** Real milliseconds, and game time as real time at a world's rate. */
  add(ms: number): void;
  addMinutes(gameMin: number): void;
  addHours(gameHours: number): void;
  set(ms: number): void;
}
export function fakeClock(ms = 0, msPerGameHour = MS_PER_GAME_HOUR): FakeClock {
  let at = ms;
  return {
    now: () => at,
    add: (x) => void (at += x),
    addMinutes: (m) => void (at += (m * msPerGameHour) / 60),
    addHours: (h) => void (at += h * msPerGameHour),
    set: (x) => void (at = x),
  };
}

/** A folder of its own for a test's files, and what removes it. */
export function tempDir(): { dir: string; remove: () => void } {
  const dir = mkdtempSync(join(tmpdir(), "lanes-server-"));
  return { dir, remove: () => rmSync(dir, { recursive: true, force: true }) };
}

// --- The world and its players --------------------------------------------------------------------------------------------

/** A world on this build's rules, opened at real time 0. */
export const smallWorld = (over: Partial<WorldInfo> = {}): WorldInfo => ({ v: 1, world: "test", seed: 4242, epochMs: 0, msPerGameHour: MS_PER_GAME_HOUR, ruleset: RULESET, ...over });

export const PLAYERS: readonly PlayerId[] = ["pl-ada-0001", "pl-ben-0002", "pl-cyd-0003", "pl-dov-0004", "pl-eve-0005", "pl-fay-0006"];

/** The same numbers for the same words, from 0 to 1. */
export function chance(...of: (string | number)[]): number {
  return createHash("sha256").update(of.join(" ")).digest().readUInt32BE(0) / 2 ** 32;
}
const pick = <T>(xs: readonly T[], x: number): T | undefined => xs[Math.min(xs.length - 1, Math.floor(x * xs.length))];

/** The board's open loads by the hub they start at, read once for an hour's orders. */
export function openLoads(w: World): Map<number, Load[]> {
  const out = new Map<number, Load[]>();
  for (const l of w.loads.values()) {
    if (l.status !== "open") continue;
    const at = out.get(l.origin);
    if (at) at.push(l);
    else out.set(l.origin, [l]);
  }
  return out;
}

export interface ScriptedOrder {
  p: PlayerId;
  a: LiveAction;
  as?: "brokerage";
}

const HAND: StandingOrder[] = [{ kind: "homeTime", afterDays: 21, restDays: 5 }];
/** Lists a player sends: the dispatcher's own, one that also books between rounds, one at a share of the ceiling, and none but days off. */
const LISTS: StandingOrder[][] = [
  [...PLAYER_DISPATCHER_ORDERS, ...HAND],
  [...PLAYER_DISPATCHER_ORDERS, { kind: "bookNow", breakEvenPlusPct: 0.05, maxDeadheadMi: 200 }, { kind: "reposition", afterIdleRounds: 2, to: { openLoadsWithinMi: 400 } }, ...HAND],
  [{ kind: "bid", maxDeadheadMi: 200, price: { mode: "ceilingPct", pct: 0.9 } }, { kind: "floor", breakEvenPlusPct: 0 }, ...HAND],
  HAND,
];

/**
 * One order from a player who has a company (`i`: which player it is), read off the world as it stands: bids and bookings
 * for a truck that waits, and now and then a list of standing orders, a hire, a move, a setting, a truck, money moved, the
 * brokerage's own, or an order the engine refuses. The same world, player and `x` (0 to 1) give the same order.
 */
export function scriptedOrder(r: Replica, p: PlayerId, i: number, x: number, board: Map<number, Load[]>): ScriptedOrder {
  const { w } = r;
  const c = r.carrier(p)!;
  const y = chance(p, w.t, x, "which");
  const trucks = w.trucksByCompany.get(c.id) ?? [];
  const idle = trucks.filter((t) => t.status === "idle");
  const load = (t: Truck): Load | undefined => {
    const near: Load[] = [];
    for (const [hub, ls] of board) if (hubMiles(w, t.hub, hub) <= 250) for (const l of ls) if (l.status === "open" && l.equipment === t.trailer) near.push(l);
    return pick(near, y);
  };
  const t = pick(idle, y);
  if (x < 0.55 && t) {
    const l = load(t);
    if (l) return { p, a: x < 0.4 ? { type: "place_bid", truckId: t.id, loadId: l.id, rate: Math.round(l.refRate * (0.85 + 0.2 * y) * 100) / 100 } : { type: "book_load", truckId: t.id, loadId: l.id } };
  }
  if (x < 0.3) return { p, a: { type: "set_night_stop", choice: y < 0.5 ? "town" : "shoulder" } };
  if (x < 0.62) return { p, a: { type: "set_standing_orders", orders: LISTS[(i + Math.floor(y * 2)) % LISTS.length]! } };
  if (x < 0.66) return { p, a: { type: "cancel_bid", truckId: (t ?? trucks[0])?.id ?? 1 } };
  if (x < 0.7 && t) {
    const open = w.net.hubs.filter((_, h) => hubOpen(w, h) && h !== t.hub);
    return { p, a: { type: "reposition_truck", truckId: t.id, hubId: pick(open, y)?.id ?? "DAL" } };
  }
  if (x < 0.74) return { p, a: { type: "reserve_deposit", fd: 50 + Math.floor(y * 200) } };
  if (x < 0.78) return { p, a: { type: "buy_fd", usd: 5 } };
  if (x < 0.82) return { p, a: y < 0.3 ? { type: "lease_truck", trailer: "van" } : { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: true, finance: true, used: y < 0.65 } };
  if (x < 0.86) {
    const who = pick(w.staff.filter((s) => s.companyId === 0 && s.kind === "driver").slice(0, 40), y);
    return { p, a: who ? { type: "offer_staff", staffId: who.id, pay: 0.7, truckId: trucks[0]?.id ?? 1 } : { type: "set_auto_staff", on: y < 0.5 } };
  }
  if (x < 0.9) return { p, a: { type: "form_brokerage", name: `Desk ${i}`, capitalFd: brokerageCapital(w, c.id) } };
  if (x < 0.94) return { p, as: "brokerage", a: { type: "set_standing_orders", orders: [{ kind: "broker", marginPct: 0.05 + 0.05 * y, maxOpenLoads: 20 }] } };
  // Refused by the engine: another company's truck, a price that is no price, and no such order.
  if (x < 0.97) return { p, a: { type: "place_bid", truckId: 1 + Math.floor(y * w.trucks.length), loadId: 1, rate: 2 } };
  if (x < 0.985) return { p, a: { type: "reserve_withdraw", fd: -1 } };
  return { p, a: { type: "no_such_order" } as unknown as LiveAction };
}
/** What the script puts into a brokerage: its bond and licence and a little over, or what the carrier has when that is less. */
const brokerageCapital = (w: World, id: number): number => {
  const need = w.cfg.token.staking.roles.broker + w.cfg.permits.brokerLicenseRenewalFd + 500;
  return Math.max(1, Math.floor(Math.min(need, w.ledger.balance(companyAccount(id)) * 0.9)));
};

export interface PlayOptions {
  /** The hour steps to play. */
  hours: number;
  players?: readonly PlayerId[];
  /** The hours over which the players' companies join, from the first one played, and each player's orders in a game day. */
  joinOver?: number;
  perDay?: number;
  /** Sees each entry once it is applied, with what it did. */
  each?: (e: Entry, done: Applied) => void;
}

/**
 * Plays a world on: each hour, the players' orders and then the hour's step. A player joins at an open starter hub, turns
 * a dispatcher on or not, and then gives `perDay` orders a game day at scripted hours. Returns the entries, in order; the
 * same replica and options give the same ones.
 */
export function play(r: Replica, o: PlayOptions): Entry[] {
  const { w } = r;
  const players = o.players ?? PLAYERS;
  const perDay = o.perDay ?? 20;
  const joinOver = Math.max(1, o.joinOver ?? 6);
  const from = w.t;
  const out: Entry[] = [];
  const add = (e: Entry): void => {
    const done = r.apply(e);
    out.push(e);
    o.each?.(e, done);
  };
  for (let h = 0; h < o.hours; h++) {
    const asks: ScriptedOrder[] = [];
    let k = 0;
    /** The hour's orders take its minutes in turn. */
    const send = (s: ScriptedOrder): void => {
      const at = w.t + Math.min(59, Math.floor(k++ / Math.ceil(Math.max(1, players.length) / 6)));
      add({ n: r.n + 1, k: "order", at, p: s.p, ...(s.as ? { as: s.as } : {}), a: s.a });
    };
    const starters = w.net.starterIdx.filter((x) => hubOpen(w, x)).map((x) => w.net.hubs[x]!.id);
    const board = openLoads(w);
    players.forEach((p, i) => {
      if (!r.companies.has(p)) {
        if (h >= Math.floor((i * joinOver) / players.length)) send({ p, a: { type: "join", name: `Company ${i + 1}`, hub: starters[i % starters.length]!, look: i % 2 ? "f" : "m" } });
        return;
      }
      if (r.carrier(p)!.createdDay === w.t / 1440 && h === Math.floor((i * joinOver) / players.length) + 1) asks.push({ p, a: { type: "set_standing_orders", orders: LISTS[i % LISTS.length]! } });
      for (let j = 0; j < perDay; j++) if (Math.floor(chance(p, Math.floor(w.t / 1440), j) * 24) === (w.t / 60) % 24) asks.push(scriptedOrder(r, p, i, chance(p, w.t, j, "what"), board));
    });
    for (const s of asks) send(s);
    add({ n: r.n + 1, k: "hour", t: w.t + 60 });
  }
  expectFrom(from, w.t, o.hours);
  return out;
}
function expectFrom(from: number, to: number, hours: number): void {
  assert.equal(to, from + hours * 60);
}

// --- What every store has to do -------------------------------------------------------------------------------------------

export interface StoreCase {
  name: string;
  /** `open` gives a new store with no world in it. */
  run(open: () => WorldStore): void;
}

const refuses = (fault: StoreFault, fn: () => void): void =>
  assert.throws(fn, (e: unknown) => {
    assert.ok(e instanceof StoreError, String(e));
    assert.equal(e.fault, fault);
    return true;
  });
const hour = (n: number): Entry => ({ n, k: "hour", t: n * 60 });
const order = (n: number, p: string, a: LiveAction): Entry => ({ n, k: "order", at: n * 60, p, a });
const JOIN: LiveAction = { type: "join", name: "Store Freight", hub: "DAL", look: "m" };
const LIST: LiveAction = { type: "set_standing_orders", orders: HAND };
const by = (account: number, cid: string): OrderMeta => ({ account, cid, wallMs: 1_000 + account });

/** A made-up day mark and packed cut: their own numbers and hashes, and no world. */
export function madeCut(day: number, worldBuild = "dev", body = `day ${day} by ${worldBuild}`): { ref: CutRef; gz: Uint8Array } {
  const gz = new Uint8Array(gzipSync(body));
  const hash = createHash("sha256").update(`world ${day}`).digest("hex");
  const sha = createHash("sha256").update(gz).digest("hex");
  return { ref: { day, t: day * 1440, n: day * 24, hash, rh: hash, sha, bytes: gz.length, url: `/api/cut/${cutName({ day, sha })}`, worldBuild }, gz };
}

/** The checks both stores pass: `for (const c of STORE_CASES) it(c.name, () => c.run(open))`. */
export const STORE_CASES: readonly StoreCase[] = [
  {
    name: "holds one world: empty until it is made, and never made twice",
    run: (open) => {
      const s = open();
      const info = smallWorld({ world: "one", seed: 7 });
      assert.equal(s.info(), null);
      assert.equal(s.head(), 0);
      refuses("empty", () => s.append(hour(1)));
      s.create(info);
      assert.deepEqual(s.info(), info);
      refuses("exists", () => s.create(smallWorld({ world: "two" })));
      assert.deepEqual(s.info(), info);
      s.close();
    },
  },
  {
    name: "keeps the entries in order, with no gap and none twice, and gives them back whole",
    run: (open) => {
      const s = open();
      s.create(smallWorld());
      const list: Entry[] = [hour(1), order(2, "pl-a", JOIN), { n: 3, k: "order", at: 61, p: "pl-a", as: "brokerage", a: LIST }, { n: 4, k: "clock", epochMs: 86_400_000 }, hour(5)];
      refuses("order", () => s.append(hour(2)));
      list.forEach((e, i) => s.append(e, e.k === "order" ? by(1, `cid-0000${i}`) : undefined));
      refuses("order", () => s.append(hour(5)));
      refuses("order", () => s.append(hour(7)));
      refuses("order", () => s.append(hour(6), by(1, "cid-hour1")));
      assert.equal(s.head(), 5);
      assert.deepEqual(s.read(0, 100), list);
      assert.deepEqual(s.read(2, 2), list.slice(2, 4));
      assert.deepEqual(s.read(5, 10), []);
      // The caller's copy is its own.
      const got = s.read(1, 1)[0]!;
      if (got.k === "order") got.p = "pl-z";
      assert.deepEqual(s.read(1, 1), [list[1]]);
      s.close();
    },
  },
  {
    name: "one id is one order of an account: a second is refused and adds nothing; another account may use the same one",
    run: (open) => {
      const s = open();
      s.create(smallWorld());
      s.append(order(1, "pl-a", JOIN), by(1, "cid-same"));
      refuses("cid", () => s.append(order(2, "pl-a", LIST), by(1, "cid-same")));
      assert.equal(s.head(), 1);
      s.append(order(2, "pl-b", JOIN), by(2, "cid-same"));
      assert.equal(s.byCid(1, "cid-same")!.n, 1);
      assert.equal(s.byCid(2, "cid-same")!.n, 2);
      assert.equal(s.byCid(3, "cid-same"), null);
      assert.equal(s.byCid(1, "cid-other"), null);
      s.close();
    },
  },
  {
    name: "keeps each order's answer: at once by its id, once only, and only an order's",
    run: (open) => {
      const s = open();
      s.create(smallWorld());
      s.append(order(1, "pl-a", JOIN), by(1, "cid-0001"));
      assert.deepEqual(s.byCid(1, "cid-0001"), { n: 1, r: null });
      const yes: OrderReply = { ok: true, n: 1, at: 60 };
      const no: OrderReply = { ok: false, code: "engine", reason: "no such truck", n: 3, at: 120 };
      s.answer(1, yes);
      assert.deepEqual(s.byCid(1, "cid-0001"), { n: 1, r: yes });
      refuses("order", () => s.answer(1, no));
      s.append(hour(2));
      refuses("order", () => s.answer(1, no));
      refuses("order", () => s.answer(2, yes));
      refuses("order", () => s.answer(9, yes));
      s.append(order(3, "pl-a", LIST), by(1, "cid-0003"));
      s.answer(3, no);
      assert.deepEqual(s.byCid(1, "cid-0001"), { n: 1, r: yes });
      assert.deepEqual(s.byCid(1, "cid-0003"), { n: 3, r: no });
      s.close();
    },
  },
  {
    name: "counts an account's orders since an entry, the lists of standing orders and the joins among them",
    run: (open) => {
      const s = open();
      s.create(smallWorld());
      s.append(order(1, "pl-a", JOIN), by(1, "cid-0001"));
      s.append(order(2, "pl-b", JOIN), by(2, "cid-0001"));
      s.append(hour(3));
      s.append(order(4, "pl-a", LIST), by(1, "cid-0004"));
      s.append(order(5, "pl-a", { type: "cancel_bid", truckId: 1 }), by(1, "cid-0005"));
      assert.deepEqual(s.countSince(1, 0), { all: 3, lists: 1, joins: 1 });
      assert.deepEqual(s.countSince(1, 1), { all: 2, lists: 1, joins: 0 });
      assert.deepEqual(s.countSince(1, 4), { all: 1, lists: 0, joins: 0 });
      assert.deepEqual(s.countSince(2, 0), { all: 1, lists: 0, joins: 1 });
      assert.deepEqual(s.countSince(3, 0), { all: 0, lists: 0, joins: 0 });
      s.close();
    },
  },
  {
    name: "keeps the days' marks in order, and gives the last few, the oldest first",
    run: (open) => {
      const s = open();
      s.create(smallWorld());
      const mark = (day: number): DayMark => {
        const { day: d, t, n, hash, rh } = madeCut(day).ref;
        return { day: d, t, n, hash, rh };
      };
      for (const d of [1, 2, 3, 5]) s.addDay(mark(d));
      refuses("order", () => s.addDay(mark(5)));
      refuses("order", () => s.addDay(mark(4)));
      assert.deepEqual(s.days(2), [mark(3), mark(5)]);
      assert.deepEqual(s.days(10), [1, 2, 3, 5].map(mark));
      assert.deepEqual(s.days(0), []);
      s.close();
    },
  },
  {
    name: "keeps cuts: the last eight days' and every 28th, the newest of a build, whole or not at all",
    run: (open) => {
      const s = open();
      s.create(smallWorld());
      assert.equal(s.newestCut(), null);
      assert.deepEqual(s.cuts(), []);
      const cuts = Array.from({ length: 40 }, (_, i) => madeCut(i + 1));
      for (const c of cuts) s.addCut(c.ref, c.gz);
      assert.deepEqual(s.newestCut(), cuts[39]!.ref);
      for (const c of cuts) {
        if (c.ref.day === 28 || c.ref.day > 32) assert.deepEqual(new Uint8Array(s.cutBody(c.ref)), c.gz);
        else refuses("damaged", () => s.cutBody(c.ref));
      }
      // The same day by another build: both are kept, and each build has its own newest.
      const other = madeCut(40, "b2");
      s.addCut(other.ref, other.gz);
      s.addCut(other.ref, other.gz);
      assert.deepEqual(s.newestCut(), other.ref);
      assert.deepEqual(s.newestCut("dev"), cuts[39]!.ref);
      assert.deepEqual(s.newestCut("b2"), other.ref);
      assert.equal(s.newestCut("b3"), null);
      // All of them, the newest first; of one day's, the last one added is.
      assert.deepEqual(s.cuts(), [other.ref, ...[40, 39, 38, 37, 36, 35, 34, 33, 28].map((d) => cuts[d - 1]!.ref)]);
      const early = madeCut(38, "b2");
      s.addCut(early.ref, early.gz);
      assert.deepEqual(s.cuts().slice(0, 5), [other.ref, cuts[39]!.ref, cuts[38]!.ref, early.ref, cuts[37]!.ref]);
      s.cuts()[0]!.day = 99;
      assert.deepEqual(s.cuts()[0], other.ref);
      // Bytes that aren't the ones the cut names.
      const bad = madeCut(41);
      refuses("damaged", () => s.addCut(bad.ref, bad.gz.slice(0, -1)));
      refuses("damaged", () => s.addCut({ ...bad.ref, bytes: bad.gz.length + 1 }, bad.gz));
      assert.deepEqual(s.newestCut(), other.ref);
      s.close();
    },
  },
  {
    name: "keeps reports, and gives the last few, the newest first",
    run: (open) => {
      const s = open();
      s.create(smallWorld());
      s.addReport({ account: 1, kind: "player", body: { text: "It rained on my truck", day: 3 }, wallMs: 5 });
      s.addReport({ account: 2, kind: "diverged", body: { day: 4 }, wallMs: 6 });
      const got = s.reports(10);
      assert.deepEqual(got.map((r) => [r.account, r.kind, r.body, r.wallMs]), [
        [2, "diverged", { day: 4 }, 6],
        [1, "player", { text: "It rained on my truck", day: 3 }, 5],
      ]);
      assert.deepEqual(s.reports(1), got.slice(0, 1));
      assert.notEqual(got[0]!.id, got[1]!.id);
      s.close();
    },
  },
];

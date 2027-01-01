import "./seed.js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { applyLevers } from "@lanes/config";
import { creditScore, encodeWorld, type GameEvent, type World } from "@lanes/engine";
import { cutExtras, RH0, rollHash, type CutExtras } from "../src/cuts.js";
import { RULESET } from "../src/game.js";
import { hearRecords } from "../src/hear.js";
import { LiveWorld, MS_PER_GAME_HOUR, type ActRecord, type LiveAction, type WorldMeta } from "../src/live.js";
import { MemoryDb } from "../src/memdb.js";
import { dayHash, EngineError, GapError, markOf, Replica, worldText, type Applied } from "../src/shared/replica.js";
import type { LiveSession } from "../src/shared/session.js";
import { entryLine, type DayMark, type Entry } from "../src/shared/wire.js";
import { play, PLAYERS, smallWorld } from "../../server/test/kit.js";
import { setPageLevers } from "./gamerun.js";

/**
 * The shared world as a fold over its list of entries (shared/replica.ts): six scripted players' five days, and every way of
 * getting to the same world. The brokerage opens on the first day here, at a price a new company can pay, so the players'
 * brokerages give orders too.
 */
const DAY = 24 * 60;
const DAYS = 5;
const INFO = smallWorld();

let back: () => void;
/** The list, what each entry did, and each day's end on the replica that ran it as it was made: its mark and its cut. */
let entries: Entry[];
const did = new Map<number, Applied>();
const cuts: { mark: DayMark; text: string }[] = [];
let first: Replica;

/** The entries as another machine reads them. */
const list = (): Entry[] => entries.map((e) => JSON.parse(entryLine(e)) as Entry);
/** Two texts of a megabyte, compared here: a failed `toBe` would print them both. */
const same = (a: string, b: string): boolean => a === b;
/** Why a cut wasn't used, or "used" (a failed check on the replica itself would print a world). */
const refusal = (p: Promise<Replica>): Promise<string> => p.then(() => "used", (e: unknown) => (e as Error).message);
/** Runs a replica on through the list from where it stands; `at` sees each day's end. */
const run = (r: Replica, at?: (day: number) => void): Replica => {
  for (const e of list().slice(r.n)) {
    const done = r.apply(e);
    if (done.k === "hour" && done.day !== null) at?.(done.day);
  }
  return r;
};

beforeAll(async () => {
  back = setPageLevers({ "unlockLadder.layers.brokerage.afterDays": 0, "token.staking.roles.broker": 500, "permits.brokerLicenseRenewalFd": 100 });
  first = Replica.fresh(INFO);
  first.listen(hearRecords);
  const texts: string[] = [];
  entries = play(first, {
    hours: DAYS * 24,
    each: (e, done) => {
      did.set(e.n, done);
      if (done.k === "hour" && done.day !== null) texts.push(first.cutText());
    },
  });
  for (const text of texts) cuts.push({ mark: await markOf(text), text });
}, 120_000);
afterAll(() => back());

describe("the list the tests run", () => {
  it("is busy: joins, bids, bookings, moves, brokerages and their orders, and the engine's refusals", () => {
    const seen = (type: string, ok: boolean, as?: string) => entries.filter((e) => e.k === "order" && e.a.type === type && e.as === as && (did.get(e.n) as { ok: boolean }).ok === ok).length;
    expect(entries.filter((e) => e.k === "hour")).toHaveLength(DAYS * 24);
    expect(seen("join", true)).toBe(PLAYERS.length);
    for (const type of ["place_bid", "book_load", "reposition_truck", "set_standing_orders", "reserve_deposit", "form_brokerage"]) expect(seen(type, true), type).toBeGreaterThan(0);
    for (const type of ["place_bid", "form_brokerage", "reserve_withdraw", "no_such_order"]) expect(seen(type, false), type).toBeGreaterThan(0);
    expect(seen("set_standing_orders", true, "brokerage")).toBeGreaterThan(0);
    expect(seen("set_standing_orders", false, "brokerage")).toBeGreaterThan(0);
    expect([...first.w.loads.values()].filter((l) => l.truckId).length + first.w.companies.reduce((s, c) => s + c.delivered, 0)).toBeGreaterThan(5);
    expect(cuts.map((c) => c.mark.day)).toEqual([1, 2, 3, 4, 5]);
    expect(new Set(cuts.map((c) => c.mark.hash)).size).toBe(DAYS);
  });
});

describe("one list, one world", () => {
  it("two replicas have the same hash and the same running hash at every day's end, and give every order the same answer", async () => {
    const r = Replica.fresh(INFO);
    r.listen(hearRecords);
    const texts: string[] = [];
    for (const e of list()) {
      const done = r.apply(e);
      expect(done).toEqual(did.get(e.n));
      if (done.k === "hour" && done.day !== null) texts.push(r.cutText());
    }
    expect(texts.map((t, i) => same(t, cuts[i]!.text))).toEqual(cuts.map(() => true));
    expect(r.n).toBe(entries.length);
    expect([...r.companies]).toEqual([...first.companies]);
    let rh = RH0;
    for (const e of entries) rh = rollHash(rh, [entryLine(e)]);
    expect(r.rh).toBe(rh);
    expect(cuts.at(-1)!.mark).toEqual({ day: DAYS, t: DAYS * DAY, n: entries.length, hash: await dayHash(texts.at(-1)!), rh });
  }, 120_000);

  it("a replica made from day two's cut goes on as the one that ran from the start, and writes the same cuts", async () => {
    const r = await Replica.fromCut(INFO, cuts[1]!.mark, cuts[1]!.text);
    expect([r.n, r.rh, r.w.t, r.epochMs]).toEqual([cuts[1]!.mark.n, cuts[1]!.mark.rh, 2 * DAY, 0]);
    expect(same(r.cutText(), cuts[1]!.text)).toBe(true);
    r.listen(hearRecords);
    run(r, (day) => expect(same(r.cutText(), cuts[day - 1]!.text), `day ${day}`).toBe(true));
    expect(r.w.t).toBe(DAYS * DAY);
    // Its players are the same companies, and it takes their orders.
    for (const p of PLAYERS) expect(r.carrier(p)!.name).toBe(first.carrier(p)!.name);
  }, 120_000);

  it("a listener changes no world, whatever it does with the events: none, the page's records, or one that throws", async () => {
    const none = Replica.fresh(INFO);
    const heard: GameEvent["kind"][] = [];
    const loud = Replica.fresh(INFO);
    const said = vi.spyOn(console, "error").mockImplementation(() => undefined);
    loud.listen((_w, e) => {
      heard.push(e.kind);
      throw new Error("a screen's own");
    });
    const hashes: Promise<string>[] = [];
    run(none, () => hashes.push(dayHash(none.cutText())));
    run(loud, () => hashes.push(dayHash(loud.cutText())));
    expect(said).toHaveBeenCalledTimes(heard.length);
    said.mockRestore();
    expect(heard).toContain("delivered");
    const want = cuts.map((c) => c.mark.hash);
    expect(await Promise.all(hashes)).toEqual([...want, ...want]);
  }, 120_000);

  it("a screen that reads every company's credit score, between entries and as events come, changes no world", async () => {
    const r = Replica.fresh(INFO);
    const read = (w: World) => w.companies.map((c) => creditScore(w, c));
    r.listen((w) => void read(w));
    const hashes: Promise<string>[] = [];
    for (const e of list()) {
      read(r.w);
      const done = r.apply(e);
      read(r.w);
      expect(done).toEqual(did.get(e.n));
      if (done.k === "hour" && done.day !== null) hashes.push(dayHash(r.cutText()));
    }
    expect(await Promise.all(hashes)).toEqual(cuts.map((c) => c.mark.hash));
    // What it read stays readable, and is the engine's own where the engine read it this round.
    expect(read(r.w)).toHaveLength(r.w.companies.length);
  }, 120_000);

  it("keeps nothing of the caller's: an entry changed after it was applied changes no world", async () => {
    const r = Replica.fresh(INFO);
    for (const e of list()) {
      r.apply(e);
      if (e.k === "order") for (const k of Object.keys(e.a)) (e.a as unknown as Record<string, unknown>)[k] = null;
    }
    expect(await dayHash(r.cutText())).toBe(cuts.at(-1)!.mark.hash);
  }, 120_000);
});

describe("the same orders through live.ts LiveWorld", () => {
  /**
   * The list as the players' own documents, each order stamped so that live.ts takes them in the list's order: at a minute
   * of its own, and none at an hour's first, which live.ts would take before the cut of a day that ends there.
   */
  async function documents(): Promise<{ db: MemoryDb; meta: WorldMeta }> {
    const db = new MemoryDb(() => 0);
    const acts = new Map<string, ActRecord[]>();
    let hour = 0;
    let k = 0;
    for (const e of entries) {
      if (e.k !== "order") {
        hour += 60;
        k = 0;
        continue;
      }
      expect(++k).toBeLessThan(60);
      const mine = acts.get(e.p) ?? [];
      acts.set(e.p, mine);
      mine.push({ s: mine.length, at: hour + k, a: e.a, ...(e.as ? { as: e.as } : {}) });
    }
    for (const [p, list] of acts) await db.doc(`players/${p}`).set({ v: 1, acts: list, archived: 0 });
    return { db, meta: { v: 1, seed: INFO.seed, epochMs: 0, msPerGameHour: MS_PER_GAME_HOUR, ruleset: RULESET } };
  }

  it("give the same world, the same month books and the same truck numbers, on each of the five days", async () => {
    const { db, meta } = await documents();
    let now = 0;
    const lw = await LiveWorld.open(db, meta, null, { now: () => now });
    lw.onReplayed = hearRecords;
    for (const c of cuts) {
      now = c.mark.day * 24 * MS_PER_GAME_HOUR;
      // Each one is a whole replay, from the seed.
      await lw.rebuild();
      expect(lw.broken).toBeNull();
      expect(lw.w.t).toBe(c.mark.t);
      const encoding = encodeWorld(lw.w, cutExtras(lw.w));
      expect(same(encoding, c.text.slice(c.text.indexOf("\n") + 1)), `day ${c.mark.day}`).toBe(true);
    }
    lw.close();
  }, 120_000);

  it("a LiveWorld is a LiveSession as it stands", async () => {
    const { db, meta } = await documents();
    const s: LiveSession = await LiveWorld.open(db, meta, null, { now: () => 0 });
    expect(s.kind).toBe("live");
    expect(s.pending()).toEqual([]);
    s.close();
  });
});

describe("what a replica doesn't take", () => {
  const order = (n: number, p: string, a: LiveAction): Entry => ({ n, k: "order", at: 0, p, a });

  it("an entry out of turn: a gap, a repeat, an hour step to another minute, a kind it doesn't know; and nothing changes", async () => {
    const r = await Replica.fromCut(INFO, cuts[0]!.mark, cuts[0]!.text);
    const at = [r.n, r.rh, r.w.t];
    const n = r.n;
    let gap: unknown;
    try {
      r.apply({ n: n + 2, k: "hour", t: DAY + 60 });
    } catch (e) {
      gap = e;
    }
    expect(gap).toBeInstanceOf(GapError);
    expect([(gap as GapError).want, (gap as GapError).got]).toEqual([n + 1, n + 2]);
    expect(() => r.apply({ n, k: "hour", t: DAY + 60 })).toThrow(GapError);
    expect(() => r.apply({ n: n + 1, k: "hour", t: DAY + 120 })).toThrow("stands at minute 1440");
    expect(() => r.apply({ n: n + 1, k: "clock", epochMs: Number.NaN })).toThrow("no time");
    expect(() => r.apply({ n: n + 1, k: "weather" } as unknown as Entry)).toThrow("kind");
    expect([r.n, r.rh, r.w.t]).toEqual(at);
    expect(same(r.cutText(), cuts[0]!.text)).toBe(true);
    expect(r.apply({ n: n + 1, k: "hour", t: DAY + 60 })).toEqual({ k: "hour", t: DAY + 60, day: null });
  });

  it("an order it refuses still counts as an entry: from nobody, a second join, a closed or unknown city, a brokerage there isn't", () => {
    const r = Replica.fresh(INFO);
    const join: LiveAction = { type: "join", name: "Lantern Freight", hub: "DAL", look: "f" };
    const no = (reason: string) => ({ k: "order", ok: false, reason });
    expect(r.apply(order(1, "pl-a", { type: "wait" }))).toEqual(no("you don't have a company yet"));
    expect(r.apply(order(2, "pl-a", { ...join, hub: "NOPE" }))).toEqual(no("a company can't start in that city"));
    // A city the map hasn't opened: the live levers open them all since 2026-12-30, so this one order is read with four open.
    const live = r.w.cfg;
    r.w.cfg = applyLevers(live, { "freight.openMap.enabled": true, "freight.localFreight.enabled": false });
    expect(r.apply(order(3, "pl-a", { ...join, hub: "LAX" }))).toMatchObject({ ok: false, reason: expect.stringContaining("isn't open yet") });
    r.w.cfg = live;
    expect(r.companies.size).toBe(0);
    expect(r.apply(order(4, "pl-a", join))).toEqual({ k: "order", ok: true, joined: 1 });
    expect(r.carrier("pl-a")).toBe(r.w.companies[0]);
    expect(r.carrier("pl-b")).toBeNull();
    expect(r.apply(order(5, "pl-a", join))).toEqual(no("you already have a company"));
    expect(r.apply({ ...order(6, "pl-a", { type: "wait" }), as: "brokerage" } as Entry)).toEqual(no("you don't have a brokerage"));
    expect(r.apply(order(7, "pl-a", { type: "wait" }))).toEqual({ k: "order", ok: true });
    expect(r.w.companies).toHaveLength(1);
    expect(r.n).toBe(7);
  });

  it("an order the engine throws on is refused in one form of words; a throw in an hour step ends the replica", () => {
    const r = Replica.fresh(INFO);
    r.apply(order(1, "pl-a", { type: "join", name: "Lantern Freight", hub: "DAL" }));
    // A world with a hole in it, for the engine to fall into.
    (r.w as unknown as { contracts: unknown }).contracts = null;
    expect(r.apply(order(2, "pl-a", { type: "accept_contract", contractId: 1 }))).toEqual({ k: "order", ok: false, reason: "that order couldn't be carried out" });
    expect(r.n).toBe(2);
    (r.w as unknown as { trucks: unknown }).trucks = null;
    let err: unknown;
    try {
      r.apply({ n: 3, k: "hour", t: 60 });
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(EngineError);
    expect(err).toMatchObject({ n: 3, t: 0 });
    expect(r.broken).toBe(err);
    expect(r.n).toBe(2);
    expect(() => r.apply({ n: 3, k: "hour", t: 60 })).toThrow(err as Error);
    expect(() => r.cutText()).toThrow(err as Error);
  });
});

describe("a clock entry", () => {
  it("moves the clock in force and nothing in the world, and a later cut carries it", async () => {
    const r = await Replica.fromCut(INFO, cuts[0]!.mark, cuts[0]!.text);
    const world = encodeWorld(r.w);
    expect(r.apply({ n: r.n + 1, k: "clock", epochMs: 6 * 24 * MS_PER_GAME_HOUR })).toEqual({ k: "clock" });
    expect(same(encodeWorld(r.w), world)).toBe(true);
    expect([r.epochMs, r.info.epochMs]).toEqual([6 * 24 * MS_PER_GAME_HOUR, 0]);
    // The day's cut was taken before it: one after it would name another entry than the day's mark.
    expect(() => r.cutText()).toThrow("a cut is taken right after");
    for (let h = 1; h <= 24; h++) r.apply({ n: r.n + 1, k: "hour", t: DAY + h * 60 });
    const text = r.cutText();
    const from = await Replica.fromCut(INFO, await markOf(text), text);
    expect(from.epochMs).toBe(6 * 24 * MS_PER_GAME_HOUR);
  }, 120_000);
});

describe("a cut", () => {
  it("is taken only right after the step that ends a game day", () => {
    const r = Replica.fresh(INFO);
    expect(() => r.cutText()).toThrow("a cut is taken right after");
    for (let h = 1; h <= 24; h++) {
      r.apply({ n: h, k: "hour", t: h * 60 });
      if (h < 24) expect(() => r.cutText()).toThrow("a cut is taken right after");
    }
    expect(r.cutText().slice(0, 200)).toContain('"day":1,');
    r.apply({ n: 25, k: "order", at: DAY, p: "pl-a", a: { type: "wait" } });
    expect(() => r.cutText()).toThrow("a cut is taken right after");
  });

  it("is used only for its own world, rules, build, day and hash", async () => {
    const { mark, text } = cuts[1]!;
    expect(await refusal(Replica.fromCut(smallWorld({ world: "other" }), mark, text))).toContain("another world");
    expect(await refusal(Replica.fromCut(smallWorld({ seed: 7 }), mark, text))).toContain("another world");
    expect(await refusal(Replica.fromCut(smallWorld({ ruleset: "lanes-live-1/0" }), mark, text))).toContain("runs on the rules");
    expect(() => Replica.fresh(smallWorld({ ruleset: "lanes-live-1/0" }))).toThrow("runs on the rules");
    for (const m of [cuts[2]!.mark, { ...mark, n: mark.n + 1 }, { ...mark, rh: cuts[2]!.mark.rh }]) expect(await refusal(Replica.fromCut(INFO, m, text))).toContain("another day or another list");
    expect(await refusal(Replica.fromCut(INFO, { ...mark, hash: cuts[2]!.mark.hash }, text))).toContain("day's hash");
    expect(await refusal(Replica.fromCut(INFO, mark, text.replace('"t",2880,', '"t",2881,')))).toContain("day's hash");
    expect(await refusal(Replica.fromCut(INFO, mark, text.slice(0, -40)))).toMatch(/whole|once/);
    expect(await refusal(Replica.fromCut(INFO, mark, "not a cut"))).toContain("not a cut");
    // Another build's cut: only by name, and what is written from it names this build.
    expect(await refusal(Replica.fromCut(INFO, mark, text, { build: "b2" }))).toContain("build dev wrote it, and this is build b2");
    const r = await Replica.fromCut(INFO, mark, text, { build: "b2", accept: ["b1", "dev"] });
    const again = r.cutText();
    expect(same(again, text)).toBe(false);
    expect(await markOf(again)).toEqual(mark);
    expect(await refusal(Replica.fromCut(INFO, mark, again))).toContain("build b2 wrote it");
  }, 120_000);

  it("has one hash with a page's notes and without, with books and truck numbers or none", async () => {
    const plain = Replica.fresh(INFO);
    run(plain);
    const server = first.cutText("server");
    const local = first.cutText("local");
    const bare = plain.cutText();
    expect(new Set([server, local, bare]).size).toBe(3);
    expect(same(worldText(local), worldText(server))).toBe(true);
    expect(same(worldText(bare), worldText(server))).toBe(true);
    // A page starts from its own copy as from the server's, with its notes back.
    const mark = cuts.at(-1)!.mark;
    const r = await Replica.fromCut(INFO, mark, local);
    expect(same(r.cutText("local"), local)).toBe(true);
    expect(same(r.cutText(), server)).toBe(true);
  }, 120_000);

  it("its hash covers the world and the bots' state, and nothing whose place in the text isn't certain", () => {
    const { w } = first;
    const line = cuts.at(-1)!.text.split("\n")[0]!;
    const x = cutExtras(w);
    const cut = (extras: unknown, enc = encodeWorld(w, extras)) => `${line}\n${enc}`;
    const of = worldText(cut(x));
    expect(same(worldText(cut({ ...x, books: null, trucks: { nos: null, byId: null } } satisfies CutExtras)), of)).toBe(true);
    expect(same(worldText(cut({ ...x, bots: { ...x.bots, profiles: [[1, {}]] } })), of)).toBe(false);
    expect(() => worldText(cut({ books: x.books, bots: x.bots, trucks: x.trucks }))).toThrow("begin with the bots' state");
    expect(() => worldText(cut(null))).toThrow("begin with the bots' state");
    expect(() => worldText(cut(x, '{"v":1,"world":[],"engine":[]}'))).toThrow("exactly once");
    expect(() => worldText(cut(x, '{"v":1,"extras":["o",0,["bots",1]],"extras":["o",0,["bots",1]]}'))).toThrow("exactly once");
    expect(() => worldText(cut(x, '{"v":1,"world":{"x":1,"extras":["o",0,["bots",1]]}}'))).toThrow("one whole value");
    expect(() => worldText(cut(x, '{"v":1,"world":[],"extras":["o",0,["bots",1]],"more":2}'))).toThrow("one whole value");
    // The key's own characters inside a player's words are not the key.
    const name = w.companies[0]!.name;
    w.companies[0]!.name = 'A,"extras":["o",0,["bots",1]]} Freight';
    try {
      expect(worldText(cut(x)).includes('A,\\"extras\\":')).toBe(true);
    } finally {
      w.companies[0]!.name = name;
    }
  });
});

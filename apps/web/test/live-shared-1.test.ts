import "./seed.js";
import { describe, expect, it } from "vitest";
import {
  ARC_PATH,
  arcDocPath,
  BODY_MAX_BYTES,
  cutText,
  hashNow,
  keptCuts,
  memoryBodies,
  noAlarm,
  packBody,
  parseAlarm,
  parseDays,
  parsePointer,
  readCut,
  recLine,
  REPLAY_BUILD,
  RH0,
  rollHash,
  sha256,
  trustChain,
  unpackBody,
} from "../src/cuts.js";
import type { TrustDoc } from "../src/cuts.js";
import { KEEP, SHARED_CUTS } from "../src/keeper.js";
import type { CollLike, DbLike, DocLike, SnapLike } from "../src/live.js";
import {
  archived,
  beat,
  bidFor,
  DAY,
  enc,
  eventually,
  G,
  kept1,
  ownHash,
  rhOf,
  Stage,
  started,
  starters,
} from "./shared-stage.js";

/**
 * The checkpoint's step 3 (cuts.ts, live.ts, keeper.ts; engineering-checkpoint-design-2026-11-16.md §4 for this step, and
 * the red team's checkpoint review): the owner's page writes a day's cut, two other players' own hashes make it kept, a page
 * starts from its body and computes the same world as a page from the seed; a record stamped before a kept cut and not in
 * it is never applied, on any page, wherever its replay starts. Step 3b: a kept cut comes with the archive of the records
 * applied up to it, and history before the newest one is the archive's on every page.
 */
describe("the shared checkpoint (step 3): the switch", () => {
  it("is off, with the red team's grace and two confirmers, or as many as a smaller world has players", () => {
    expect(SHARED_CUTS).toBe(false);
    expect(KEEP.graceMin).toBe(6 * 60);
    expect(KEEP.confirmers).toBe(2);
    expect(KEEP.fewPlayers).toBe(true);
  });

  it("off, a page reads and writes no document of step 3", async () => {
    const seen: string[] = [];
    const st = new Stage();
    const spy: DbLike = {
      doc: (path) => {
        seen.push(path);
        return st.db.doc(path);
      },
      collection: (path) => {
        seen.push(path);
        return st.db.collection(path);
      },
    };
    const a = await st.open("alice", { shared: false, db: spy });
    await a.lw.submit({ type: "join", name: "Alice Haul", hub: starters[0]! });
    await st.until(DAY + G);
    await st.run(2);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.filter((p) => p === "world" || p.startsWith("world/") || p.endsWith("/x/days"))).toEqual([]);
    expect(a.lw.ownDays()).toEqual([]);
    expect(a.lw.startedKind).toBe("seed");
  }, 120_000);
});

describe("the shared checkpoint (step 3): written, kept, and started from", () => {
  it("the owner's page writes the day's cut six game hours on; two other players' hashes keep it; a new page starts from its body and computes the seed's world, then stays in step", async () => {
    const st = new Stage();
    const owner = await st.open("olga", { owner: true });
    const a = await st.open("alice");
    const b = await st.open("bob");
    await a.lw.submit({ type: "join", name: "Alice Haul", hub: starters[0]! });
    await b.lw.submit({ type: "join", name: "Bob Freight", hub: starters[1]! });
    const meta = JSON.stringify(await st.doc("world/meta"));
    expect(JSON.parse(meta)).toEqual(st.meta);

    // An hour short of the grace: every page has hashed the day, and nothing is said or written.
    await st.until(DAY + G - 60);
    for (const p of st.pages) await ownHash(p, 1);
    await st.round();
    await st.round();
    expect(await st.doc("days/alice")).toBeUndefined();
    expect(await st.doc("world/checkpoint")).toBeUndefined();
    expect(st.bodies.bodies.size).toBe(0);

    // At the grace the owner's page writes the body, then its pointer; nobody else has reported, so it isn't kept.
    await st.until(DAY + G);
    await st.round(owner);
    const pointer = parsePointer(await st.doc("world/checkpoint"));
    expect(pointer.bodies.map((x) => [x.day, x.t, x.build])).toEqual([[1, DAY, REPLAY_BUILD]]);
    const body = pointer.bodies[0]!;
    expect(body.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(body.hash).toBe(await ownHash(owner, 1));
    expect(st.bodies.bodies.size).toBe(1);
    await st.round(owner);
    expect(await st.trust(1)).toBeNull();
    // The body is the cut's text, packed: its hash is the pointer's, and its first line carries the cut (finding 4).
    const text = (await unpackBody(st.bodies.bodies.get(body.asset)!))!;
    expect(await sha256(text)).toBe(body.hash);
    const cut = readCut(text)!;
    expect(cut.line).toMatchObject({ v: 2, world: owner.lw.worldKey(), build: REPLAY_BUILD, t: DAY });
    expect(cut.line.rh).toMatch(/^[0-9a-f]{64}$/);
    // No archive is in the store before the cut is kept.
    expect((await st.db.collection(ARC_PATH).get()).docs).toEqual([]);
    expect(cut.line.companies.map((c) => c[0]).sort()).toEqual(["alice", "bob"]);

    // The owner's own hash never counts, and one other player's isn't enough.
    await st.round(a);
    const report = parseDays(await st.doc("days/alice"))!;
    expect(report).toMatchObject({ world: owner.lw.worldKey(), build: REPLAY_BUILD });
    expect(report.days).toEqual([{ day: 1, hash: body.hash, rh: cut.line.rh, from: "seed" }]);
    expect(body.rh).toBe(cut.line.rh);
    owner.keeper["nextReadAt"] = 0;
    await st.round(owner);
    expect(await st.trust(1)).toBeNull();
    // A page opened now starts from the seed: the body isn't kept yet.
    const early = await st.open("erin");
    expect(early.lw.startedKind).toBe("seed");
    st.close(early);

    // The second player's makes it kept.
    await st.round(b);
    owner.keeper["nextReadAt"] = 0;
    await st.round(owner);
    const trust = (await st.trust(1))!;
    expect(trust).toMatchObject({ day: 1, t: DAY, hash: body.hash, build: REPLAY_BUILD, by: ["alice", "bob"] });
    // The trust document carries the cut's running hash and names the archive of the records applied up to it, one
    // document from minute 0: the two joins, in the order the world applied them.
    expect(trust.rh).toBe(cut.line.rh);
    expect(trust.arc).toMatchObject({ from: 0, to: DAY, parts: 1, n: 2 });
    expect(await st.doc(arcDocPath(trust.arc))).toMatchObject({ v: 1, world: owner.lw.worldKey(), from: 0, to: DAY, n: 2, parts: 1, hash: trust.arc.hash });
    const records = await archived(st, 1);
    expect(records.map((x) => [x[0], x[1].s, x[1].a.type])).toEqual([["alice", 0, "join"], ["bob", 0, "join"]]);
    expect(rollHash(RH0, records.map((x) => recLine(x[0], x[1])))).toBe(trust.rh);
    // No page replayed for it: each had applied exactly its records.
    for (const p of st.pages) expect(p.lw.needRebuild).toBe(false);

    // The day reports are their own documents (finding 9), the alarm was never needed, and world/meta was never rewritten (finding 8).
    expect(Object.keys((await st.doc("players/alice"))!).sort()).toEqual(["acts", "archived", "next", "v"]);
    expect(await st.doc("world/alarm")).toBeUndefined();
    expect(JSON.stringify(await st.doc("world/meta"))).toBe(meta);

    // A new page starts from the body; a page with the checkpoint off replays from the seed. One world.
    await st.run(3);
    const c = await st.open("carol");
    expect(c.lw.startedKind).toBe("shared");
    expect(c.lw.startedFrom).toBe(DAY);
    const d = await st.open("dave", { shared: false });
    expect(d.lw.startedFrom).toBeNull();
    expect(enc(c.lw.w)).toBe(enc(d.lw.w));
    expect(enc(c.lw.w)).toBe(enc(a.lw.w));
    expect(c.lw.w.companies.filter((x) => x.strategy.startsWith("player:")).length).toBe(2);
    // On through the next boundary, with orders on the way: the page from the body computes the same day as the others.
    await st.run(DAY / 60, async (h) => {
      if (h % 5 !== 2) return;
      for (const p of [a, b]) {
        const bid = bidFor(p.lw);
        if (bid) await p.lw.submit(bid);
      }
    });
    expect(st.minute()).toBeGreaterThan(2 * DAY);
    expect(enc(c.lw.w)).toBe(enc(d.lw.w));
    expect(enc(c.lw.w)).toBe(enc(b.lw.w));
    const day2 = await ownHash(a, 2);
    expect(await ownHash(c, 2)).toBe(day2);
    expect(await ownHash(owner, 2)).toBe(day2);
    expect(c.lw.ownDays().find((x) => x.day === 2)!.from).toBe("cp:1");
    // The page from the body never computed day 1, so it has nothing to say about it.
    expect(c.lw.ownDays().some((x) => x.day === 1)).toBe(false);
  }, 240_000);

  it("the hash is of the whole cut: the same world over other records, at another minute, of another build, world or companies is another hash", async () => {
    const order = (n: number) => recLine("alice", { s: n, at: 5, a: { type: "wait" } });
    const rh = rollHash(RH0, [order(0)]);
    const line = { world: "1:0:r", build: "b1", t: DAY, rh, companies: [["alice", 7]] as [string, number][] };
    const h = await sha256(cutText(line, "{}"));
    const others = [
      { ...line, rh: rollHash(RH0, [order(0), order(1)]) }, // a refused order is a record too: the same world
      { ...line, rh: rollHash(RH0, [order(1)]) },
      { ...line, rh: rollHash(rh, []) }, // a day later, with no record since
      { ...line, t: 2 * DAY },
      { ...line, build: "b2" },
      { ...line, world: "1:0:r2" },
      { ...line, companies: [["alice", 8]] as [string, number][] },
    ];
    for (const o of others) expect(await sha256(cutText(o, "{}"))).not.toBe(h);
    expect(await sha256(cutText(line, "{ }"))).not.toBe(h);
    expect(await sha256(cutText({ ...line }, "{}"))).toBe(h);
    // And a cut's text comes apart again as it went in.
    const back = readCut(cutText(line, '{"a":"x\\ny"}'))!;
    expect(back.line).toEqual({ v: 2, ...line });
    expect(back.encoding).toBe('{"a":"x\\ny"}');
    expect(readCut("no line")).toBeNull();
    expect(readCut('{"v":1}\n{}')).toBeNull();
    expect(readCut(cutText({ ...line, rh: "" }, "{}"))).toBeNull();
  });

  it("the running hash is the browser's own SHA-256, taken without a wait, over the day's records in order", async () => {
    for (const text of ["", "abc", "é\u0000\n\ud83d\ude9a", "x".repeat(55), "x".repeat(56), "x".repeat(64), "y".repeat(100_000)]) expect(hashNow(text), `${text.length} characters`).toBe(await sha256(text));
    const a = recLine("alice", { s: 0, at: 5, a: { type: "wait" } });
    const b = recLine("bob", { s: 0, at: 5, a: { type: "wait" } });
    expect(a).toBe('["alice",{"s":0,"at":5,"a":{"type":"wait"}}]');
    expect(rollHash(RH0, [a, b])).toBe(await sha256(`\n${a}\n${b}`));
    expect(rollHash(RH0, [a, b])).not.toBe(rollHash(RH0, [b, a]));
    // The same records split over two days are another history than in one.
    expect(rollHash(rollHash(RH0, [a]), [b])).not.toBe(rollHash(RH0, [a, b]));
    expect(rollHash(rollHash(RH0, [a, b]), [])).not.toBe(rollHash(RH0, [a, b]));
  });

  it("a body packs to JSON and back exactly, and never unpacks past its cap", async () => {
    const text = cutText({ world: "w", build: "b", t: DAY, rh: "0".repeat(64), companies: [] }, JSON.stringify({ big: "x".repeat(200_000), odd: "é\u0000\n" }));
    const packed = await packBody(text);
    expect(JSON.parse(packed)).toMatchObject({ v: 1 });
    expect(packed.length).toBeLessThan(text.length / 20);
    expect(await unpackBody(packed)).toBe(text);
    expect(await unpackBody(packed, 1000)).toBeNull();
    expect(await unpackBody("not json")).toBeNull();
    expect(await unpackBody(JSON.stringify({ v: 1, gz: "AAAA" }))).toBeNull();
    expect(BODY_MAX_BYTES).toBeGreaterThan(64 * 1024 * 1024);
  });
});

describe("the shared checkpoint (step 3): the late-order rule", () => {
  it("the trust documents in order: each archive begins where the one before ended, from minute 0; a withdrawn cut no longer stands and its trust document still freezes its records", () => {
    const h = (c: string) => c.repeat(64);
    const doc = (day: number, from: number, world = "w"): TrustDoc => ({ world, build: "b", day, t: day * DAY, hash: h(`${day}`), by: ["x", "y"], at: 0, rh: h("a"), arc: { from, to: day * DAY, hash: h("c"), parts: 1, n: 0, bytes: 0 } });
    // Day 4's archive covers days 2 to 4, whose own cuts were never kept. Day 9's doesn't begin where day 4's ended.
    const chain = trustChain([doc(4, DAY), doc(1, 0), doc(9, 5 * DAY), doc(2, 0, "another")], "w");
    expect(chain.map((d) => [d.day, d.arc.from])).toEqual([[1, 0], [4, DAY]]);
    expect(trustChain([doc(2, DAY)], "w")).toEqual([]);
    expect(trustChain([doc(1, 0)], "another")).toEqual([]);
    expect(keptCuts(chain, noAlarm()).map((k) => k.day)).toEqual([1, 4]);
    expect(keptCuts(chain, { ...noAlarm(), barred: [{ day: 1, hash: h("1") }] }).map((k) => k.day)).toEqual([4]);
    expect(keptCuts(chain, { ...noAlarm(), barred: [{ day: 1, hash: h("2") }] }).map((k) => k.day)).toEqual([1, 4]);
  });

  it("a record stamped before a kept cut and not in it is never applied and never replays a page: on pages that ran through it, a page from the body, and a page from the seed", async () => {
    const s = await started();
    const { st, owner, a, b } = s;
    await kept1(s);
    const c = await st.open("carol"); // from the body
    expect(c.lw.startedKind).toBe("shared");
    const before = enc(a.lw.w);
    const rebuilds = new Map(st.pages.map((p) => [p, 0]));
    for (const p of st.pages) {
      const real = p.lw.rebuild.bind(p.lw);
      p.lw.rebuild = async (f) => {
        rebuilds.set(p, rebuilds.get(p)! + 1);
        return real(f);
      };
    }
    // A held write lands, or a stamp is forged: Erin's join, stamped two hours before the boundary.
    await st.db.doc("players/erin").set({ v: 1, acts: [{ s: 0, at: DAY - 120, a: { type: "join", name: "Erin Late", hub: starters[2]!, look: "m" } }], archived: 0 });
    await st.settle();
    for (const p of st.pages) {
      expect(rebuilds.get(p), p.uid).toBe(0);
      expect(p.lw.needRebuild).toBe(false);
      expect(p.lw.w.companies.some((x) => x.name === "Erin Late")).toBe(false);
      expect(enc(p.lw.w)).toBe(before);
    }
    // A page that can't read the body replays from the seed, over the archive's records (finding 7): the same world.
    const noBodies = memoryBodies();
    const fromSeed = await st.open("frank", { bodies: noBodies });
    expect(fromSeed.lw.startedKind).toBe("seed");
    expect(fromSeed.lw.w.companies.some((x) => x.name === "Erin Late")).toBe(false);
    expect(enc(fromSeed.lw.w)).toBe(before);
    // A page with the checkpoint off applies it: that is today's page, and why the rule needs every page on it.
    const plain = await st.open("gina", { shared: false });
    expect(plain.lw.w.companies.some((x) => x.name === "Erin Late")).toBe(true);
    st.close(plain);

    // Erin's next order, stamped after the cut, counts on every page, whatever its number (finding 6).
    const at = Math.ceil(st.minute()) + 5;
    await st.db.doc("players/erin").set({ v: 1, acts: [{ s: 0, at: DAY - 120, a: { type: "join", name: "Erin Late", hub: starters[2]!, look: "m" } }, { s: 1, at, a: { type: "join", name: "Erin Again", hub: starters[2]!, look: "m" } }], archived: 0 });
    await st.run(1);
    for (const p of st.pages) expect(p.lw.w.companies.some((x) => x.name === "Erin Again"), p.uid).toBe(true);
    expect(enc(c.lw.w)).toBe(enc(a.lw.w));
    expect(enc(fromSeed.lw.w)).toBe(enc(a.lw.w));
    expect(enc(owner.lw.w)).toBe(enc(b.lw.w));
    // The next day's cut carries the late record's absence: its archive holds Erin's second order, and neither her first.
    await st.until(2 * DAY + G);
    const day2 = await ownHash(a, 2);
    for (const p of [owner, b, c, fromSeed]) expect(await ownHash(p, 2), p.uid).toBe(day2);
    await st.round();
    await st.round(owner);
    owner.keeper["nextReadAt"] = 0;
    await st.round(owner);
    expect((await st.trust(2))!.arc).toMatchObject({ from: DAY, to: 2 * DAY });
    expect((await archived(st, 1)).some((x) => x[0] === "erin")).toBe(false);
    expect((await archived(st, 2)).filter((x) => x[0] === "erin").map((x) => x[1].s)).toEqual([1]);
    // A page from the seed now reads both archives: neither holds Erin's first order, though her numbers have passed it.
    const later = await st.open("hana", { bodies: noBodies });
    expect(later.lw.startedKind).toBe("seed");
    expect(later.lw.w.companies.some((x) => x.name === "Erin Late")).toBe(false);
    expect(enc(later.lw.w)).toBe(enc(a.lw.w));
  }, 240_000);

  it("a log forged out of order: sequence 10 before the cut and 9 after it; every page applies 9 (finding 6)", async () => {
    const st = new Stage();
    const owner = await st.open("olga", { owner: true });
    const a = await st.open("alice");
    const b = await st.open("bob");
    await a.lw.submit({ type: "join", name: "Alice Haul", hub: starters[0]! });
    await b.lw.submit({ type: "join", name: "Bob Freight", hub: starters[1]! });
    // In the store before the boundary: number 10 stamped before it (an order from an account with no company yet: it
    // doesn't count), number 9 after it.
    await st.db.doc("players/zed").set({ v: 1, acts: [{ s: 9, at: DAY + G + 90, a: { type: "join", name: "Zed Nine", hub: starters[2]!, look: "m" } }, { s: 10, at: DAY - 200, a: { type: "cancel_bid", truckId: 1 } }], archived: 0 });
    await st.until(DAY + G);
    for (const p of st.pages) await ownHash(p, 1);
    const s = { st, owner, players: [a, b], a, b };
    const trust = await kept1(s);
    expect(trust.arc.n).toBe(2);
    expect((await archived(st, 1)).filter((x) => x[0] === "zed")).toEqual([]);
    const c = await st.open("carol");
    expect(c.lw.startedKind).toBe("shared");
    const seed = await st.open("dave", { bodies: memoryBodies() });
    expect(seed.lw.startedKind).toBe("seed");
    await st.run(3);
    for (const p of st.pages) expect(p.lw.w.companies.some((x) => x.name === "Zed Nine"), p.uid).toBe(true);
    expect(enc(c.lw.w)).toBe(enc(a.lw.w));
    expect(enc(seed.lw.w)).toBe(enc(a.lw.w));
  }, 240_000);

  it("history before a kept cut is frozen: an old order rewritten or erased in the store replays no page from the body (finding 7)", async () => {
    const s = await started();
    const { st, a } = s;
    // A third player's two orders before the boundary, in the store in time.
    const acts = [
      { s: 0, at: 400, a: { type: "join", name: "Ivan Old", hub: starters[2]!, look: "m" } },
      { s: 1, at: 500, a: { type: "cancel_bid", truckId: 1 } },
      { s: 2, at: 600, a: { type: "cancel_bid", truckId: 2 } },
    ];
    await st.db.doc("players/ivan").set({ v: 1, acts, archived: 0 });
    await st.settle();
    for (const p of st.pages) await ownHash(p, 1);
    await kept1(s);
    const c = await st.open("carol");
    expect(c.lw.startedKind).toBe("shared");
    expect(c.lw.w.companies.some((x) => x.name === "Ivan Old")).toBe(true);
    const world = enc(c.lw.w);
    // Rewritten (another body under number 1), then erased (number 1 gone, number 2 rewritten: the erasing write's mark).
    await st.db.doc("players/ivan").set({ v: 1, acts: [acts[0], { s: 1, at: 500, a: { type: "cancel_bid", truckId: 99 } }, acts[2]], archived: 0 });
    await st.settle();
    expect(c.lw.needRebuild).toBe(false);
    await st.db.doc("players/ivan").set({ v: 1, acts: [acts[0], { s: 2, at: 600, a: { type: "cancel_bid", truckId: 98 } }], archived: 0 });
    await st.settle();
    expect(c.lw.needRebuild).toBe(false);
    expect(enc(c.lw.w)).toBe(world);
    expect(enc(c.lw.w)).toBe(enc(a.lw.w));
  }, 240_000);

  it("a player's own order that reached the store after the cut was kept: said once, never carried out, and the page doesn't replay (finding 5)", async () => {
    const st = new Stage();
    // Alice's page writes through a store that can hold her orders document's writes.
    let held: (() => void)[] | null = null;
    const slow: DbLike = {
      collection: (p) => st.db.collection(p),
      doc: (p) => {
        const d = st.db.doc(p);
        if (p !== "players/alice") return d;
        return { ...d, set: (data) => (held ? new Promise<void>((res) => held!.push(() => void d.set(data).then(res))) : d.set(data)) };
      },
    };
    const owner = await st.open("olga", { owner: true });
    const a = await st.open("alice", { db: slow });
    const b = await st.open("bob");
    const c0 = await st.open("carol");
    await a.lw.submit({ type: "join", name: "Alice Haul", hub: starters[0]! });
    await b.lw.submit({ type: "join", name: "Bob Freight", hub: starters[1]! });
    await c0.lw.submit({ type: "join", name: "Carol Cartage", hub: starters[2]! });
    await st.until(DAY - 60);
    // An hour before the boundary Alice gives an order; the network holds its write.
    held = [];
    const told: number[] = [];
    a.lw.onLate = (r) => told.push(r.s);
    const sending = a.lw.submit({ type: "cancel_bid", truckId: 1 });
    for (let i = 0; i < 50 && held.length === 0; i++) await beat();
    expect(held.length).toBe(1);
    await st.until(DAY + G);
    for (const p of st.pages) await ownHash(p, 1);
    // The owner's page reads the store itself: Alice's order isn't in it, and the cut is made and kept without it.
    await st.round(b, c0);
    await st.round(owner);
    owner.keeper["nextReadAt"] = 0;
    await st.round(owner);
    const trust = (await st.trust(1))!;
    expect(trust.by).toEqual(["bob", "carol"]);
    expect((await archived(st, 1)).filter((x) => x[0] === "alice").map((x) => x[1].s)).toEqual([0]);
    // The write lands, stamped an hour before the boundary.
    const release = held;
    held = null;
    for (const f of release) f();
    const sent = await sending;
    expect(sent.at).toBeLessThan(DAY);
    await st.settle();
    // Her page looks the order up in the archive of its minute, and says it isn't there.
    await eventually(() => told.length > 0);
    expect(told).toEqual([sent.s]);
    for (const p of st.pages) expect(p.lw.needRebuild, p.uid).toBe(false);
    expect(enc(a.lw.w)).toBe(enc(b.lw.w));
    // Said once, however often the store repeats it.
    await st.run(2);
    expect(told).toEqual([sent.s]);
    expect(a.lw.pending()).toEqual([]);
  }, 240_000);
});

describe("the shared checkpoint (step 3): the owner's page reads the store itself before it writes (finding 5)", () => {
  it("an order the owner's page hadn't heard is read, the day computed again, and the cut carries it", async () => {
    const st = new Stage();
    // The owner's page hears nothing of the players' collection after its first snapshot.
    let deaf = false;
    const quiet: DbLike = {
      doc: (p) => st.db.doc(p),
      collection: (p): CollLike => {
        const c = st.db.collection(p);
        if (p !== "players") return c;
        return { get: () => c.get(), onSnapshot: (next, err) => c.onSnapshot((snap) => (deaf ? undefined : next(snap)), err) };
      },
    };
    const owner = await st.open("olga", { owner: true, db: quiet });
    const a = await st.open("alice");
    const b = await st.open("bob");
    await a.lw.submit({ type: "join", name: "Alice Haul", hub: starters[0]! });
    await b.lw.submit({ type: "join", name: "Bob Freight", hub: starters[1]! });
    await st.until(DAY - 120);
    deaf = true;
    const order = await b.lw.submit({ type: "cancel_bid", truckId: 1 });
    expect(order.at).toBeLessThan(DAY);
    await st.until(DAY + G);
    for (const p of st.pages) await ownHash(p, 1);
    const theirs = await ownHash(a, 1);
    expect(await ownHash(owner, 1)).not.toBe(theirs); // the owner's page computed the day without Bob's order
    // Its round reads the store, finds the order, writes nothing, and computes the day again.
    await st.round(owner);
    expect(await st.doc("world/checkpoint")).toBeUndefined();
    expect(st.bodies.bodies.size).toBe(0);
    expect(await ownHash(owner, 1)).toBe(theirs);
    await st.round(a, b);
    await st.round(owner);
    owner.keeper["nextReadAt"] = 0;
    await st.round(owner);
    const trust = (await st.trust(1))!;
    expect(trust.hash).toBe(theirs);
    expect((await archived(st, 1)).filter((x) => x[0] === "bob").map((x) => x[1].s)).toEqual(Array.from({ length: order.s + 1 }, (_, i) => i));
  }, 240_000);

  it("a saved copy of the players' orders isn't an answer: nothing is written until the store itself answers", async () => {
    const st = new Stage();
    let cached = true;
    const mark = <T extends object>(x: T): T => (cached ? { ...x, metadata: { fromCache: true } } : x);
    const stale: DbLike = {
      doc: (p): DocLike => {
        const d = st.db.doc(p);
        return p.startsWith("players/") && p.split("/").length === 2 ? { ...d, get: async () => mark(await d.get()) as SnapLike } : d;
      },
      collection: (p): CollLike => {
        const c = st.db.collection(p);
        return p === "players" ? { ...c, get: async () => mark(await c.get()) } : c;
      },
    };
    const owner = await st.open("olga", { owner: true, db: stale });
    const a = await st.open("alice");
    const b = await st.open("bob");
    await a.lw.submit({ type: "join", name: "Alice Haul", hub: starters[0]! });
    await b.lw.submit({ type: "join", name: "Bob Freight", hub: starters[1]! });
    await st.until(DAY + G);
    for (const p of st.pages) await ownHash(p, 1);
    await st.round(owner);
    await st.round(owner);
    expect(await st.doc("world/checkpoint")).toBeUndefined();
    expect(owner.keeper.note).toMatch(/saved copy/);
    cached = false;
    await st.round(owner);
    expect(parsePointer(await st.doc("world/checkpoint")).bodies.length).toBe(1);
  }, 240_000);
});

describe("the shared checkpoint (step 3): the owner's round and the players' log chunks", () => {
  it("the round returns and the day's cut is written and kept, with documents in the store whose chunk counts aren't counts, or count chunks that aren't there", async () => {
    const s = await started();
    const { st, owner, a, b } = s;
    for (const [i, archived] of [1e12, 2.5, -4, "9", 1001, null].entries()) await st.db.doc(`players/odd${i}`).set({ v: 1, acts: [], archived });
    await st.db.doc("players/odd9").set({ v: 1, acts: [], archived: 1000 });
    await st.settle();
    await st.round(a, b);
    const t0 = Date.now();
    await st.round(owner);
    expect(parsePointer(await st.doc("world/checkpoint")).bodies.map((x) => x.day)).toEqual([1]);
    owner.keeper["nextReadAt"] = 0;
    await st.round(owner);
    expect((await st.trust(1))!.by).toEqual(["alice", "bob"]);
    expect(owner.keeper.note).toBe("");
    expect(Date.now() - t0).toBeLessThan(20_000);
  }, 120_000);
});

describe("the shared checkpoint (step 3): a body left in the store (finding 5)", () => {
  it("a body from days ago, with reports that matched it then, is never kept over an order every page has applied since", async () => {
    const s = await started();
    const { st, owner, a, b } = s;
    await st.round(a, b);
    await st.round(owner); // the body and its pointer; the owner's page is closed before it reads the reports
    const body = parsePointer(await st.doc("world/checkpoint")).bodies[0]!;
    st.close(owner);
    // An order stamped before the boundary lands. Nothing is kept, so every page applies it (their reports stay as they were:
    // those pages are closed before they report again).
    await st.db.doc("players/erin").set({ v: 1, acts: [{ s: 0, at: DAY - 120, a: { type: "join", name: "Erin Late", hub: starters[2]!, look: "m" } }], archived: 0 });
    await st.settle();
    for (const p of [a, b]) expect(p.lw.w.companies.some((x) => x.name === "Erin Late")).toBe(true);
    // Three days on the owner's page opens again: day 1 is too far back for it to compute again on the way.
    await st.until(3 * DAY + G);
    const again = await st.open("olga", { owner: true });
    await ownHash(again, 3);
    expect(again.lw.ownDays().map((c) => c.day)).toEqual([3, 2]);
    await st.round(again);
    again.keeper["nextReadAt"] = 0;
    await st.round(again);
    const pointer = parsePointer(await st.doc("world/checkpoint"));
    expect(pointer.bodies.map((x) => x.day)).toEqual([3, 1]);
    expect(pointer.bodies[1]!.hash).toBe(body.hash);
    // Two players' reports match day 1's old body, and it is not kept: this page doesn't stand by it.
    expect(parseDays(await st.doc("days/alice"))!.days.find((d) => d.day === 1)!.hash).toBe(body.hash);
    expect(await st.trust(1)).toBeNull();
    for (const p of st.pages) expect(p.lw.w.companies.some((x) => x.name === "Erin Late"), p.uid).toBe(true);
  }, 240_000);
});

describe("the shared checkpoint (step 3): a report that differs, and the alarm (findings 3 and 8)", () => {
  it("one player's differing hash stops the cut being kept; the owner's page computes the day again and stands; ignoring that player keeps it", async () => {
    const s = await started({ players: ["alice", "bob", "mallory"] });
    const { st, owner, a, b } = s;
    const meta = JSON.stringify(await st.doc("world/meta"));
    const world = owner.lw.worldKey();
    // Mallory's page reports another hash for the day, over the same records.
    const lie = "f".repeat(64);
    st.close(s.players[2]!);
    await st.db.doc("days/mallory").set({ v: 1, world, build: REPLAY_BUILD, days: [{ day: 1, hash: lie, rh: rhOf(owner, 1), from: "seed" }] });
    await st.round(a, b);
    await st.round(owner); // the body and its pointer
    const body = parsePointer(await st.doc("world/checkpoint")).bodies[0]!;
    await st.round(owner); // the reports: two match, one differs
    expect(await st.trust(1)).toBeNull();
    let alarm = parseAlarm(await st.doc("world/alarm"), world);
    expect(alarm.open.map((o) => [o.day, o.hash, o.uid, o.theirs])).toEqual([[1, body.hash, "mallory", lie]]);
    expect(JSON.stringify(await st.doc("world/meta"))).toBe(meta); // the alarm is its own document
    // The owner's page computes the day again, from a start before it, and gets its hash again: it stands.
    expect(owner.lw.startedFrom).toBeNull();
    await ownHash(owner, 1);
    await st.round(owner);
    alarm = parseAlarm(await st.doc("world/alarm"), world);
    expect(alarm.stood).toEqual([{ day: 1, hash: body.hash }]);
    expect(alarm.barred).toEqual([]);
    expect(await ownHash(owner, 1)).toBe(body.hash);
    // Still open, so still not kept, and a new page starts from the seed.
    owner.keeper["nextReadAt"] = 0;
    await st.round(owner);
    expect(await st.trust(1)).toBeNull();
    const c = await st.open("carol");
    expect(c.lw.startedKind).toBe("seed");
    // The owner's decision: that player's reports no longer count, for good.
    await owner.keeper.ignore("mallory");
    await st.round(owner);
    expect((await st.trust(1))!.by).toEqual(["alice", "bob"]);
    alarm = parseAlarm(await st.doc("world/alarm"), world);
    expect(alarm.open).toEqual([]);
    expect(alarm.ignored).toEqual([{ uid: "mallory" }]);
    const d = await st.open("dave");
    expect(d.lw.startedKind).toBe("shared");
    expect(enc(d.lw.w)).toBe(enc(a.lw.w));
    expect(enc(b.lw.w)).toBe(enc(a.lw.w));
    expect(JSON.stringify(await st.doc("world/meta"))).toBe(meta);
  }, 240_000);

  it("a report against a kept cut: no page starts from its body until the owner's page has answered; it stood, and pages start from it again; withdrawn, pages from it start again, over the same records", async () => {
    const s = await started({ players: ["alice", "bob", "mallory"] });
    const { st, owner, a } = s;
    st.close(s.players[2]!);
    await st.round(a, s.b);
    await st.round(owner);
    await st.round(owner);
    const trust = (await st.trust(1))!;
    const world = owner.lw.worldKey();
    const c = await st.open("carol");
    expect(c.lw.startedKind).toBe("shared");
    // A late record, left out by the kept cut.
    await st.db.doc("players/erin").set({ v: 1, acts: [{ s: 0, at: DAY - 120, a: { type: "join", name: "Erin Late", hub: starters[2]!, look: "m" } }], archived: 0 });
    // Mallory's page reports another hash for the kept day, over the same records.
    await st.db.doc("days/mallory").set({ v: 1, world, build: REPLAY_BUILD, days: [{ day: 1, hash: "e".repeat(64), rh: trust.rh, from: "seed" }] });
    owner.keeper["nextReadAt"] = 0;
    await st.round(owner);
    expect(parseAlarm(await st.doc("world/alarm"), world).open.length).toBe(1);
    // Open and not yet answered: a new page doesn't start from the body. It replays from the seed over the archive's
    // records: the same world.
    const d = await st.open("dave");
    expect(d.lw.startedKind).toBe("seed");
    expect(d.lw.w.companies.some((x) => x.name === "Erin Late")).toBe(false);
    expect(enc(d.lw.w)).toBe(enc(a.lw.w));
    expect(enc(c.lw.w)).toBe(enc(a.lw.w));
    // The owner's page answers: computed again over the archive, the day hashes as it did. The report stays on the list,
    // and pages start from the body again.
    await ownHash(owner, 1);
    await st.round(owner);
    const alarm = parseAlarm(await st.doc("world/alarm"), world);
    expect([alarm.stood, alarm.open.map((o) => o.uid)]).toEqual([[{ day: 1, hash: trust.hash }], ["mallory"]]);
    await st.settle();
    const g = await st.open("gina");
    expect(g.lw.startedKind).toBe("shared");
    expect(enc(g.lw.w)).toBe(enc(a.lw.w));
    // The owner withdraws the cut for good: the pages that came from its body start again, from the seed and the archive.
    // The day's records stay as the archive has them: the late record stays out, on every page.
    const before = enc(a.lw.w);
    await owner.keeper.bar(1, trust.hash);
    await st.settle();
    expect(owner.lw.sharedView().kept).toEqual([]);
    expect(owner.lw.sharedView().trust.map((d) => d.day)).toEqual([1]);
    expect([c.lw.startedKind, g.lw.startedKind]).toEqual(["seed", "seed"]);
    for (const p of st.pages) expect(p.lw.w.companies.some((x) => x.name === "Erin Late"), p.uid).toBe(false);
    expect(enc(a.lw.w)).toBe(before);
    expect(enc(c.lw.w)).toBe(before);
    const e = await st.open("frank");
    expect(e.lw.startedKind).toBe("seed");
    expect(enc(e.lw.w)).toBe(before);
  }, 240_000);

  it("a page whose own hash of a kept day differs, over the same records, starts again from the body, and its report stands as the alarm", async () => {
    const s = await started({ players: ["alice", "bob", "dora"] });
    const { st, owner, a, b } = s;
    const odd = s.players[2]!;
    const world = owner.lw.worldKey();
    // Dora's browser computes the day differently (stood in for: her page's own hash of it is another).
    (odd.lw as unknown as { ownCuts: Map<number, { hash: string | null }> }).ownCuts.get(1)!.hash = "d".repeat(64);
    // Kept by the two others, before her page reports.
    await st.round(a, b);
    await st.round(owner);
    await st.round(owner);
    const trust = (await st.trust(1))!;
    await st.settle();
    // Her page sees its own hash differ over the same records, and starts again from the body.
    expect(odd.lw.startedKind).toBe("shared");
    expect(enc(odd.lw.w)).toBe(enc(a.lw.w));
    // Its report of the day stands, and the owner's page raises the alarm on it.
    await st.round(odd);
    expect(parseDays(await st.doc("days/dora"))!.days).toEqual([{ day: 1, hash: "d".repeat(64), rh: trust.rh, from: "seed" }]);
    owner.keeper["nextReadAt"] = 0;
    await st.round(owner);
    expect(parseAlarm(await st.doc("world/alarm"), world).open.map((o) => [o.uid, o.hash])).toEqual([["dora", trust.hash]]);
    expect(b.lw.needRebuild).toBe(false);
  }, 240_000);

  it("a page that had applied a record the cut left out reports the day over other records, which raises no alarm; it starts again from the kept body and takes that day out of its report", async () => {
    const st = new Stage();
    // Bob's page hears the world's documents only when the test lets it.
    let worldHeld = false;
    const waiting: (() => void)[] = [];
    const lagging: DbLike = {
      doc: (p) => st.db.doc(p),
      collection: (p): CollLike => {
        const c = st.db.collection(p);
        if (p !== "world") return c;
        return { get: () => c.get(), onSnapshot: (next, err) => c.onSnapshot((snap) => (worldHeld ? void waiting.push(() => next(snap)) : next(snap)), err) };
      },
    };
    const owner = await st.open("olga", { owner: true });
    const a = await st.open("alice");
    const b = await st.open("bob", { db: lagging });
    const c = await st.open("carol");
    await a.lw.submit({ type: "join", name: "Alice Haul", hub: starters[0]! });
    await b.lw.submit({ type: "join", name: "Bob Freight", hub: starters[1]! });
    await c.lw.submit({ type: "join", name: "Carol Cartage", hub: starters[2]! });
    await st.until(DAY + G);
    for (const p of st.pages) await ownHash(p, 1);
    const world = owner.lw.worldKey();
    worldHeld = true;
    // Kept by Alice's and Carol's hashes; Bob's page hasn't heard.
    await st.round(a, c);
    await st.round(owner);
    owner.keeper["nextReadAt"] = 0;
    await st.round(owner);
    const trust = (await st.trust(1))!;
    expect(trust.by).toEqual(["alice", "carol"]);
    // A late record lands. Bob's page, not knowing the cut, applies it, and reports its new hash of the day.
    await st.db.doc("players/erin").set({ v: 1, acts: [{ s: 0, at: DAY - 120, a: { type: "join", name: "Erin Late", hub: starters[2]!, look: "m" } }], archived: 0 });
    await st.settle();
    expect(b.lw.w.companies.some((x) => x.name === "Erin Late")).toBe(true);
    expect(a.lw.w.companies.some((x) => x.name === "Erin Late")).toBe(false);
    const bobs = await ownHash(b, 1);
    expect(bobs).not.toBe(trust.hash);
    await st.round(b);
    expect(parseDays(await st.doc("days/bob"))!.days[0]).toMatchObject({ day: 1, hash: bobs });
    expect(parseDays(await st.doc("days/bob"))!.days[0]!.rh).not.toBe(trust.rh);
    // Over other records than the cut's, his report is neither a confirmation nor a report against it.
    owner.keeper["nextReadAt"] = 0;
    await st.round(owner);
    expect(parseAlarm(await st.doc("world/alarm"), world).open).toEqual([]);
    // Then Bob's page hears of the kept cut: its records for the day aren't the archive's, so it starts again, from the
    // kept body. That day isn't its own computation any more, and leaves its report.
    worldHeld = false;
    for (const f of waiting.splice(0)) f();
    await st.settle();
    expect(b.lw.w.companies.some((x) => x.name === "Erin Late")).toBe(false);
    expect([b.lw.startedKind, b.lw.startedFrom]).toEqual(["shared", DAY]);
    expect(enc(b.lw.w)).toBe(enc(a.lw.w));
    await st.round(b);
    expect(parseDays(await st.doc("days/bob"))!.days).toEqual([]);
    owner.keeper["nextReadAt"] = 0;
    await st.round(owner);
    expect(parseAlarm(await st.doc("world/alarm"), world).open).toEqual([]);
    const d = await st.open("dave");
    expect(d.lw.startedKind).toBe("shared");
  }, 240_000);
});

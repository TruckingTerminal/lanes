import "./seed.js";
import { describe, expect, it } from "vitest";
import {
  cutText,
  memoryBodies,
  memoryCuts,
  noAlarm,
  packBody,
  parseAlarm,
  parseDays,
  parsePointer,
  parseTrust,
  REPLAY_BUILD,
  unpackBody,
} from "../src/cuts.js";
import type { BodyStore } from "../src/cuts.js";
import { assetBodies } from "../src/keeper.js";
import type { LiveAction } from "../src/live.js";
import { liveDays } from "../../sim/src/liveDays.js";
import { archived, bidFor, DAY, enc, G, kept1, ownHash, Stage, started, starters, type Page } from "./shared-stage.js";

describe("the shared checkpoint (step 3): small worlds, a store without the capability, and a body that fails its check", () => {
  it("with the fewPlayers lever off and the wait off, no other player, or one: the cut is written and never kept, and pages start as they do today", async () => {
    const st = new Stage();
    const owner = await st.open("olga", { owner: true, keep: { fewPlayers: false, waitMin: Infinity } });
    await owner.lw.submit({ type: "join", name: "Olga Lines", hub: starters[0]! });
    await st.until(DAY + G);
    await ownHash(owner, 1);
    await st.round(owner);
    await st.round(owner);
    expect(parsePointer(await st.doc("world/checkpoint")).bodies.length).toBe(1);
    expect(await st.trust(1)).toBeNull();
    // A page whose account has no company says nothing: only a player's page reports.
    const a = await st.open("alice");
    expect(a.lw.startedKind).toBe("seed");
    await ownHash(a, 1);
    await st.round(a);
    expect(await st.doc("days/alice")).toBeUndefined();
    // One other player, hashing the same day (her company came after the cut, so her report of it counts neither way).
    await a.lw.submit({ type: "join", name: "Alice Haul", hub: starters[1]! });
    await st.run(1);
    await st.round(a);
    expect(parseDays(await st.doc("days/alice"))!.days.map((d) => d.day)).toEqual([1]);
    owner.keeper["nextReadAt"] = 0;
    await st.round(owner);
    expect(await st.trust(1)).toBeNull();
    const b = await st.open("bob");
    expect(b.lw.startedKind).toBe("seed");
    expect(enc(b.lw.w)).toBe(enc(owner.lw.w));
    // The late-order rule isn't in force either: nothing is kept, so a late record is applied by every page, as today.
    const old = parsePointer(await st.doc("world/checkpoint")).bodies[0]!;
    await st.db.doc("players/erin").set({ v: 1, acts: [{ s: 0, at: DAY - 120, a: { type: "join", name: "Erin Late", hub: starters[2]!, look: "m" } }], archived: 0 });
    await st.settle();
    for (const p of st.pages) expect(p.lw.w.companies.some((x) => x.name === "Erin Late"), p.uid).toBe(true);
    // Until a cut is kept it follows the owner's page's own computation: the day computed again, its body replaces the old
    // one, and the old body is deleted from the store.
    const again = await ownHash(owner, 1);
    expect(again).not.toBe(old.hash);
    await st.round(owner);
    const now = parsePointer(await st.doc("world/checkpoint"));
    expect(now.bodies.map((x) => [x.day, x.hash])).toEqual([[1, again]]);
    expect(now.gone).toEqual([]);
    expect([...st.bodies.bodies.keys()]).toEqual([now.bodies[0]!.asset]);
  }, 240_000);

  it("the store keeps the newest bodies and the newest kept one, and deletes a body it drops", async () => {
    const st = new Stage();
    // (The wait is off here, so that a day nobody reports on stays without a kept cut.)
    const owner = await st.open("olga", { owner: true, keep: { bodies: 2, waitMin: Infinity } });
    const a = await st.open("alice");
    const b = await st.open("bob");
    await a.lw.submit({ type: "join", name: "Alice Haul", hub: starters[0]! });
    await b.lw.submit({ type: "join", name: "Bob Freight", hub: starters[1]! });
    for (let day = 1; day <= 4; day++) {
      await st.until(day * DAY + G);
      for (const p of st.pages) await ownHash(p, day);
      if (day <= 2) await st.round(a, b); // the players' pages are closed from day 3 on, as far as reports go
      await st.round(owner);
      owner.keeper["nextReadAt"] = 0;
      await st.round(owner);
    }
    const pointer = parsePointer(await st.doc("world/checkpoint"));
    expect(pointer.bodies.map((x) => x.day)).toEqual([4, 3, 2]);
    expect(pointer.gone).toEqual([]);
    expect([...st.bodies.bodies.keys()].sort()).toEqual(pointer.bodies.map((x) => x.asset).sort());
    expect(owner.lw.sharedView().kept.map((k) => k.day)).toEqual([1, 2]);
    // A new page starts from the newest kept body, two days back, and replays on under both days' marks.
    const c = await st.open("carol");
    expect(c.lw.startedKind).toBe("shared");
    expect(c.lw.startedFrom).toBe(2 * DAY);
    expect(enc(c.lw.w)).toBe(enc(a.lw.w));
  }, 240_000);

  it("with the fewPlayers lever on: an empty world's cut is kept on the owner's page alone, one other player's world needs that player, and a differing hash still stops it", async () => {
    const st = new Stage();
    const owner = await st.open("olga", { owner: true, keep: { fewPlayers: true } });
    await owner.lw.submit({ type: "join", name: "Olga Lines", hub: starters[0]! });
    await st.until(DAY + G);
    await ownHash(owner, 1);
    await st.round(owner);
    await st.round(owner);
    expect((await st.trust(1))!.by).toEqual([]);
    const a = await st.open("alice");
    expect(a.lw.startedKind).toBe("shared");
    expect(a.lw.startedFrom).toBe(DAY);
    // Day 2, with one other player in the world: her hash is needed, and enough.
    await a.lw.submit({ type: "join", name: "Alice Haul", hub: starters[1]! });
    await st.until(2 * DAY + G);
    await ownHash(owner, 2);
    await st.round(owner);
    owner.keeper["nextReadAt"] = 0;
    await st.round(owner);
    expect(await st.trust(2)).toBeNull();
    await ownHash(a, 2);
    await st.round(a);
    owner.keeper["nextReadAt"] = 0;
    await st.round(owner);
    expect((await st.trust(2))!.by).toEqual(["alice"]);
  }, 240_000);

  it("a store that takes no body (the artifact without the assets capability): nothing is written but the players' reports, and every page runs as it did", async () => {
    const st = new Stage();
    const none = memoryBodies(false);
    const owner = await st.open("olga", { owner: true, bodies: none });
    const a = await st.open("alice", { bodies: none });
    const b = await st.open("bob", { bodies: none });
    await a.lw.submit({ type: "join", name: "Alice Haul", hub: starters[0]! });
    await b.lw.submit({ type: "join", name: "Bob Freight", hub: starters[1]! });
    await st.until(DAY + G);
    for (const p of st.pages) await ownHash(p, 1);
    await st.round();
    await st.round();
    expect(await st.doc("world/checkpoint")).toBeUndefined();
    expect(await st.trust(1)).toBeNull();
    expect(await st.doc("world/alarm")).toBeUndefined();
    expect(owner.keeper.note).toMatch(/assets capability/);
    expect(parseDays(await st.doc("days/alice"))!.days.length).toBe(1);
    const c = await st.open("carol", { bodies: none });
    expect(c.lw.startedKind).toBe("seed");
    expect(enc(c.lw.w)).toBe(enc(a.lw.w));
    // It doesn't ask the store again on every round.
    let puts = 0;
    const counted: BodyStore = { ...none, put: async (x) => (puts++, none.put(x)) };
    (owner.keeper as unknown as { bodies: BodyStore }).bodies = counted;
    await st.round(owner);
    await st.round(owner);
    expect(puts).toBe(0);
  }, 240_000);

  it("a body that doesn't hash to its pointer, or of another build or world, is never started from", async () => {
    const s = await started();
    const { st, owner, a } = s;
    const trust = await kept1(s);
    const pointer = parsePointer(await st.doc("world/checkpoint"));
    const body = pointer.bodies[0]!;
    const good = st.bodies.bodies.get(body.asset)!;
    // Spoiled in the store: another text under the same id.
    const text = (await unpackBody(good))!;
    st.bodies.bodies.set(body.asset, await packBody(text.replace('"t":1440', '"t":1441')));
    const c = await st.open("carol");
    expect(c.lw.startedKind).toBe("seed");
    expect(enc(c.lw.w)).toBe(enc(a.lw.w));
    st.bodies.bodies.set(body.asset, "garbage");
    expect((await st.open("dave")).lw.startedKind).toBe("seed");
    st.bodies.bodies.set(body.asset, good);
    expect((await st.open("erin")).lw.startedKind).toBe("shared");
    // The pointer says another replay build wrote it: not this page's to start from, though the archive still holds.
    await st.db.doc("world/checkpoint").set({ v: 1, bodies: [{ ...body, build: "another-build" }], gone: [] });
    await st.settle();
    expect((await st.open("frank")).lw.startedKind).toBe("seed");
    // A trust document for another world (left from before a restart) keeps nothing.
    await st.db.doc("world/checkpoint").set({ v: 1, bodies: [body], gone: [] });
    await st.db.doc("world/cpm-1").set({ v: 2, ...trust, world: "1:0:another" });
    await st.settle();
    expect((await st.open("gina")).lw.startedKind).toBe("seed");
    expect(owner.lw.sharedView().kept).toEqual([]);
  }, 240_000);

  it("the artifact's assets as the body store: a JSON file up, nothing without the capability, one more try on a busy store or a dropped read", async () => {
    const up: { type: string; text: string }[] = [];
    const deleted: string[] = [];
    let fail: string | null = null;
    const assets = {
      upload: async (blob: Blob, o?: { type?: string }) => {
        if (fail) {
          const code = fail;
          if (fail === "store_unavailable") fail = null;
          throw { code };
        }
        up.push({ type: `${blob.type}|${o?.type}`, text: await blob.text() });
        return { id: "a".repeat(32), sizeBytes: blob.size };
      },
      delete: async (id: string) => void deleted.push(id),
    };
    let reads = 0;
    const store = assetBodies(assets, async (id) => (++reads === 1 ? null : `body of ${id}`));
    const packed = await packBody(cutText({ world: "w", build: "b", t: DAY, rh: "0".repeat(64), companies: [] }, "{}"));
    expect(await store.put(packed)).toEqual({ id: "a".repeat(32), bytes: packed.length });
    expect(up).toEqual([{ type: "application/json|application/json", text: packed }]);
    // A busy store: once more, and it lands.
    fail = "store_unavailable";
    expect((await store.put(packed))!.id).toBe("a".repeat(32));
    expect(up.length).toBe(2);
    // Not this view's after all: the same as no capability. Anything else is the caller's to hear.
    fail = "not_granted";
    expect(await store.put(packed)).toBeNull();
    fail = "quota_or_state";
    await expect(store.put(packed)).rejects.toMatchObject({ code: "quota_or_state" });
    fail = null;
    // A read that fails is tried once more.
    expect(await store.get("x1")).toBe("body of x1");
    expect(reads).toBe(2);
    await store.delete("x1");
    expect(deleted).toEqual(["x1"]);
    // No capability (every viewer but the owner and editors): nothing is stored or deleted, and bodies are still read.
    const reader = assetBodies(null, async (id) => `body of ${id}`);
    expect(await reader.put(packed)).toBeNull();
    await reader.delete("x2");
    expect(deleted).toEqual(["x1"]);
    expect(await reader.get("x2")).toBe("body of x2");
  }, 30_000);

  it("malformed store documents read as nothing", () => {
    expect(parsePointer(undefined)).toEqual({ bodies: [], gone: [] });
    expect(parsePointer({ v: 1, bodies: [{ day: 1, t: 1441, hash: "a".repeat(64), world: "w", build: "b", asset: "x" }] }).bodies).toEqual([]);
    expect(parsePointer({ v: 1, bodies: [{ day: 1, t: DAY, hash: "A".repeat(64), world: "w", build: "b", asset: "x" }] }).bodies).toEqual([]);
    expect(parsePointer({ v: 1, bodies: [{ day: 1, t: DAY, hash: "a".repeat(64), world: "w", build: "b", asset: "../x" }] }).bodies).toEqual([]);
    expect(parsePointer({ v: 2, bodies: [{ day: 1, t: DAY, hash: "a".repeat(64), world: "w", build: "b", asset: "x" }] }).bodies).toEqual([]);
    expect(parsePointer({ v: 1, bodies: [{ day: 1, t: DAY, hash: "a".repeat(64), rh: "b".repeat(64), world: "w", build: "b", asset: "x" }], gone: ["ok", "../no", 7] })).toMatchObject({ bodies: [{ day: 1 }], gone: ["ok"] });
    expect(parsePointer({ v: 1, bodies: [{ day: 1, t: DAY, hash: "a".repeat(64), world: "w", build: "b", asset: "x" }] }).bodies).toEqual([]);
    const arc = { from: 0, to: DAY, hash: "c".repeat(64), parts: 1, n: 3, bytes: 99 };
    const trust = { v: 2, world: "w", build: "b", day: 1, t: DAY, hash: "a".repeat(64), by: ["x", 3], at: 5, rh: "b".repeat(64), arc };
    expect(parseTrust(trust)).toEqual({ world: "w", build: "b", day: 1, t: DAY, hash: "a".repeat(64), by: ["x"], at: 5, rh: "b".repeat(64), arc });
    const wrong: Record<string, unknown>[] = [{ v: 1 }, { hash: "a".repeat(63) }, { rh: "" }, { rh: undefined }, { arc: undefined }, { arc: [] }, { day: 0, t: 0 }, { t: DAY + 1 }];
    for (const a of [{ to: 2 * DAY }, { from: DAY }, { from: 7 }, { from: -DAY }, { hash: "nope" }, { parts: 0 }, { parts: 1e9 }, { parts: 1.5 }, { n: -1 }]) wrong.push({ arc: { ...arc, ...a } });
    for (const w of wrong) expect(parseTrust({ ...trust, ...w }), JSON.stringify(w)).toBeNull();
    expect(parseAlarm({ v: 1, world: "other", open: [{ day: 1, hash: "a".repeat(64), uid: "u", theirs: "b".repeat(64) }] }, "w")).toEqual(noAlarm());
    expect(parseAlarm({ v: 1, world: "w", open: [{ day: 1, hash: "a".repeat(64), uid: "u", theirs: "b".repeat(64) }, { day: "1" }], barred: [{ day: 2, hash: "c".repeat(64) }], ignored: [{ uid: "u", day: 3 }, { uid: "v" }, { uid: "w", day: "4" }, { day: 5 }] }, "w")).toMatchObject({ open: [{ uid: "u" }], barred: [{ day: 2 }], ignored: [{ uid: "u", day: 3 }, { uid: "v" }] });
    expect(parseDays({ v: 1, world: "w", build: "b", days: [{ day: 1, hash: "a".repeat(64), rh: "b".repeat(64), from: "seed" }, { day: 2, hash: "nope", rh: "b".repeat(64) }, { day: 3, hash: "a".repeat(64) }] })!.days).toEqual([{ day: 1, hash: "a".repeat(64), rh: "b".repeat(64), from: "seed" }]);
    expect(parseDays({ v: 1, world: "w", build: "b", days: Array.from({ length: 40 }, (_, day) => ({ day, hash: "a".repeat(64), rh: "b".repeat(64) })) })!.days.length).toBe(16);
    expect(parseDays({ v: 2 })).toBeNull();
  });
});

describe("the shared checkpoint (step 3): the node replay of a copy of the store (finding 3's judge)", () => {
  it("replays the copy from the seed under the kept cuts and gives the pages' hash of each day, beside what the store says", async () => {
    const s = await started();
    const { st, a } = s;
    const trust = await kept1(s);
    // A late record, and a player whose report differs: both are in the copy.
    await st.db.doc("players/erin").set({ v: 1, acts: [{ s: 0, at: DAY - 120, a: { type: "join", name: "Erin Late", hub: starters[2]!, look: "m" } }], archived: 0 });
    await st.db.doc("days/mallory").set({ v: 1, world: a.lw.worldKey(), build: REPLAY_BUILD, days: [{ day: 1, hash: "f".repeat(64), rh: trust.rh, from: "seed" }] });
    await st.settle();
    const copy = [...(st.db as unknown as { docs: Map<string, Record<string, unknown>> }).docs];
    const out = await liveDays(copy, st.clock);
    expect(out).toMatchObject({ world: a.lw.worldKey(), build: REPLAY_BUILD, minute: a.lw.w.t });
    expect(out.days.map((d) => d.day)).toEqual([1]);
    const day = out.days[0]!;
    expect(day.hash).toBe(trust.hash);
    expect(day.kept).toBe(trust.hash);
    expect(day.body).toBe(trust.hash);
    expect(day.reports.map((r) => [r.uid, r.hash === day.hash]).sort()).toEqual([["alice", true], ["bob", true], ["mallory", false]]);
    // Without the trust document in the copy the late record counts, and the day hashes otherwise: the copy must carry them.
    const bare = await liveDays(copy.filter(([p]) => !p.startsWith("world/cpm-")), st.clock);
    expect(bare.days[0]!.hash).not.toBe(trust.hash);
    expect(bare.days[0]!.kept).toBeNull();
  }, 240_000);
});

describe("the shared checkpoint (step 3): with this browser's own cuts (step 2a)", () => {
  it("a page's own cut of the kept minute is the kept cut byte for byte: it starts from it without fetching, and what's before it is settled", async () => {
    const st = new Stage();
    const store = memoryCuts();
    const owner = await st.open("olga", { owner: true });
    const a = await st.open("alice", { cuts: store });
    const b = await st.open("bob");
    await a.lw.submit({ type: "join", name: "Alice Haul", hub: starters[0]! });
    await b.lw.submit({ type: "join", name: "Bob Freight", hub: starters[1]! });
    await st.until(DAY + G);
    for (const p of st.pages) await ownHash(p, 1);
    const trust = await kept1({ st, owner, players: [a, b], a, b });
    const local = [...store.cuts.values()].find((c) => c.t === DAY)!;
    expect(local.hash).toBe(trust.hash);
    expect(local.rh).toBe(trust.rh);
    // Alice's page reloads: its own cut, no fetch.
    st.close(a);
    let fetched = 0;
    const counting: BodyStore = { ...st.bodies, get: async (id) => (fetched++, st.bodies.get(id)) };
    const again = await st.open("alice", { cuts: store, bodies: counting });
    expect(again.lw.startedKind).toBe("local");
    expect(again.lw.startedFrom).toBe(DAY);
    expect(fetched).toBe(0);
    expect(enc(again.lw.w)).toBe(enc(b.lw.w));
    // Its own computation of the day is still its own to report.
    expect(again.lw.ownDays().map((c) => [c.day, c.hash])).toEqual([[1, trust.hash]]);
    // A late record before the cut doesn't move it: everything before the kept minute is settled.
    await st.db.doc("players/erin").set({ v: 1, acts: [{ s: 0, at: DAY - 120, a: { type: "join", name: "Erin Late", hub: starters[2]!, look: "m" } }], archived: 0 });
    await st.settle();
    expect(again.lw.needRebuild).toBe(false);
    st.close(again);
    const third = await st.open("alice", { cuts: store, bodies: counting });
    expect(third.lw.startedKind).toBe("local");
    expect(third.lw.w.companies.some((x) => x.name === "Erin Late")).toBe(false);
    // A cut of its own that disagrees with the kept one of its minute is passed over for the body.
    for (const c of store.cuts.values()) if (c.t === DAY) c.hash = "c".repeat(64);
    st.close(third);
    const fourth = await st.open("alice", { cuts: store, bodies: counting });
    expect(fourth.lw.startedKind).toBe("shared");
    expect(fetched).toBe(1);
  }, 240_000);
});

describe("the shared checkpoint (step 3): fuzz (the design's §4)", () => {
  /** A small generator, so a failing run can be run again. */
  const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0), seed / 2 ** 32);

  it("random orders from three players over three days: pages from each day's body, from the seed and straight through hash every boundary alike", async () => {
    for (const seed of [11, 20261117]) {
      const rand = rng(seed);
      const st = new Stage(1000 + seed);
      const owner = await st.open("olga", { owner: true });
      const players: Page[] = [];
      for (const [i, uid] of ["alice", "bob", "cora"].entries()) {
        const p = await st.open(uid);
        await p.lw.submit({ type: "join", name: `${uid} Haul`, hub: starters[i]! });
        players.push(p);
      }
      const order = (p: Page): LiveAction | null => {
        if (!p.lw.player) return null;
        const trucks = p.lw.w.trucksByCompany.get(p.lw.player.id) ?? [];
        const truck = trucks[Math.floor(rand() * trucks.length)];
        const pick = rand();
        if (pick < 0.4) return bidFor(p.lw);
        if (pick < 0.55 && truck) return { type: "cancel_bid", truckId: truck.id };
        if (pick < 0.7) return { type: "set_standing_orders", orders: [{ kind: "bid", maxDeadheadMi: 50 + Math.floor(rand() * 250), price: { mode: "ceilingPct", pct: 0.8 + rand() * 0.15 } }, { kind: "floor", breakEvenPlusPct: rand() * 0.2 }] };
        if (pick < 0.8 && truck) return { type: "reposition_truck", truckId: truck.id, hubId: starters[Math.floor(rand() * starters.length)]! };
        if (pick < 0.9 && truck) return rand() < 0.5 ? { type: "park_truck", truckId: truck.id } : { type: "unpark_truck", truckId: truck.id };
        return { type: "cancel_bid", truckId: 900_000 + Math.floor(rand() * 1000) }; // refused: it still moves a mark
      };
      const late: Page[] = [];
      for (let day = 1; day <= 3; day++) {
        await st.run((day * DAY + G - st.minute()) / 60, async () => {
          for (const p of players) {
            if (rand() > 0.35) continue;
            const a = order(p);
            if (a) await p.lw.submit(a);
          }
        });
        const want = await ownHash(owner, day);
        for (const p of [...players, ...late]) expect(await ownHash(p, day), `seed ${seed} day ${day} ${p.uid}`).toBe(want);
        await st.round(...players);
        await st.round(owner);
        owner.keeper["nextReadAt"] = 0;
        await st.round(owner);
        expect((await st.trust(day))!.hash).toBe(want);
        // A page from this day's body, and (once) one from the seed that can read no body.
        const fromBody = await st.open(`late${day}`);
        expect(fromBody.lw.startedKind).toBe("shared");
        expect(fromBody.lw.startedFrom).toBe(day * DAY);
        late.push(fromBody);
        if (day === 2) {
          const fromSeed = await st.open("seeded", { bodies: memoryBodies() });
          expect(fromSeed.lw.startedKind).toBe("seed");
          late.push(fromSeed);
        }
        for (const p of late) expect(enc(p.lw.w), `seed ${seed} day ${day} ${p.uid}`).toBe(enc(owner.lw.w));
      }
      await st.run(5);
      for (const p of [...players, ...late]) expect(enc(p.lw.w), `seed ${seed} ${p.uid}`).toBe(enc(owner.lw.w));
      for (const p of st.pages) p.lw.close();
    }
  }, 600_000);
});

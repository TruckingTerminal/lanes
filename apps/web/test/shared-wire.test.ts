import "./seed.js";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { worldBuild } from "../server-build.mjs";
import { replayBuild } from "../replay-build.mjs";
import { BUDGET, parseActs, type LiveAction } from "../src/live.js";
import { checkOrder, cutName, entryLine, type Entry } from "../src/shared/wire.js";

const CID = "cid-0123456789";
const ask = (a: unknown, more: Record<string, unknown> = {}): unknown => ({ cid: CID, a, ...more });
/** As a body arrives: text, then JSON. */
const sent = (x: unknown): unknown => JSON.parse(JSON.stringify(x));

/** Every order type the engine's list names (types.ts Action), read from its source, and the page's own join. */
function types(): string[] {
  const src = readFileSync(new URL("../../../packages/engine/src/types.ts", import.meta.url), "utf8");
  const from = src.indexOf("export type Action =");
  const block = src.slice(from, src.indexOf(";\n\n", from));
  return [...new Set([...block.matchAll(/\| \{ type: "([a-z_]+)"/g)].map((m) => m[1]!)), "join"];
}

describe("an order as it arrives", () => {
  it("of every type passes as live.ts parseActs reads it", () => {
    const all = types();
    expect(all.length).toBeGreaterThan(70);
    for (const type of all) {
      const a = type === "join" ? { type, name: "Lantern Freight", hub: "DAL" } : type === "set_standing_orders" ? { type, orders: [] } : { type, zeta: 1, truckId: 3 };
      const got = checkOrder(sent(ask(a)));
      const read = parseActs([{ s: 0, at: 0, a }], BUDGET)[0]!;
      expect(got, type).toEqual({ ok: true, ask: { cid: CID, a: read.a } });
    }
  });

  it("is refused where parseActs drops it, and never throws", () => {
    const deep = JSON.parse(`{"type":"wait","x":${"[".repeat(200)}${"]".repeat(200)}}`) as unknown;
    expect(checkOrder(ask(deep)).ok).toBe(true);
    let pit: unknown = 1;
    for (let i = 0; i < 100_000; i++) pit = [pit];
    const bad: unknown[] = [undefined, null, 3, "order", [], {}, ask(undefined), ask(null), ask("wait"), ask([]), ask({}), ask({ type: 4 }), ask({ type: "join" }), ask({ type: "join", name: "A" }), ask({ type: "join", name: 4, hub: "DAL" }), ask({ type: "wait", x: pit })];
    for (const x of bad) expect(checkOrder(x).ok).toBe(false);
  });

  it("needs an id of its own, and no company but the player's carrier or its brokerage", () => {
    const wait = { type: "wait" };
    for (const cid of [undefined, "", "short", "x".repeat(65), "has a space", 12345678, null]) expect(checkOrder({ cid, a: wait }).ok).toBe(false);
    expect(checkOrder(ask(wait, { as: "brokerage" }))).toEqual({ ok: true, ask: { cid: CID, a: wait, as: "brokerage" } });
    expect(checkOrder(ask(wait))).toEqual({ ok: true, ask: { cid: CID, a: wait } });
    for (const as of ["carrier", "", null, 1]) expect(checkOrder(ask(wait, { as })).ok).toBe(false);
  });

  it("is held to the sizes an order may have, and says when it is too long", () => {
    const of = (type: string, chars: number) => {
      const a = { type, x: "" };
      a.x = "y".repeat(chars - JSON.stringify(a).length);
      return checkOrder(sent(ask(a)));
    };
    expect(of("place_bid", BUDGET.chars).ok).toBe(true);
    expect(of("place_bid", BUDGET.chars + 1)).toEqual({ ok: false, reason: "That order is too long to send." });
    expect(of("set_standing_orders", BUDGET.standing).ok).toBe(true);
    expect(of("set_standing_orders", BUDGET.standing + 1)).toEqual({ ok: false, reason: "That order is too long to send." });
    // Past what any order may be, it isn't read at all.
    expect(of("place_bid", 9_000)).toEqual({ ok: false, reason: "The server couldn't read that order." });
  });

  it("comes out as its text in the list reads back: keys in order, a join shaped, and nothing the text can't hold", () => {
    const raw = JSON.parse(`{"cid":"${CID}","extra":1,"a":{"type":"join","hub":"DAL","name":"${"N".repeat(50)}","look":"x","__proto__":{"truckId":7},"b":{"z":1,"a":[{"d":1,"c":2}]}}}`) as unknown;
    const got = checkOrder(raw);
    if (!got.ok) throw new Error(got.reason);
    expect(JSON.stringify(got.ask.a)).toBe(`{"b":{"a":[{"c":2,"d":1}],"z":1},"hub":"DAL","look":"m","name":"${"N".repeat(32)}","type":"join"}`);
    expect((got.ask.a as unknown as { truckId?: number }).truckId).toBeUndefined();
    const e: Entry = { n: 1, k: "order", at: 0, p: "pl-a", a: got.ask.a };
    expect(JSON.stringify((JSON.parse(entryLine(e)) as { a: unknown }).a)).toBe(JSON.stringify(got.ask.a));
  });
});

describe("an entry's line", () => {
  it("doesn't depend on the order of any object's keys, and reads back as the entry", () => {
    const a = { type: "set_standing_orders", orders: [{ kind: "bid", maxDeadheadMi: 150, price: { mode: "clearsNear", pct: 0 } }] } as LiveAction;
    const b = { orders: [{ price: { pct: 0, mode: "clearsNear" }, maxDeadheadMi: 150, kind: "bid" }], type: "set_standing_orders" } as LiveAction;
    const one: Entry = { n: 7, k: "order", at: 412, p: "pl-a", as: "brokerage", a };
    const two = { a: b, as: "brokerage", p: "pl-a", at: 412, k: "order", n: 7 } as Entry;
    expect(entryLine(one)).toBe(entryLine(two));
    expect(entryLine(one)).toBe('{"a":{"orders":[{"kind":"bid","maxDeadheadMi":150,"price":{"mode":"clearsNear","pct":0}}],"type":"set_standing_orders"},"as":"brokerage","at":412,"k":"order","n":7,"p":"pl-a"}');
    expect(JSON.parse(entryLine(one))).toEqual(one);
    const hour: Entry = { n: 8, k: "hour", t: 480 };
    const clock: Entry = { n: 9, k: "clock", epochMs: 1_800_000_000_000 };
    for (const e of [hour, clock]) expect(JSON.parse(entryLine(e))).toEqual(e);
  });

  it("leaves out what JSON leaves out, and tells apart what differs", () => {
    const base: Entry = { n: 1, k: "order", at: 0, p: "pl-a", a: { type: "wait" } };
    expect(entryLine({ ...base, as: undefined })).toBe(entryLine(base));
    const others: Entry[] = [{ ...base, n: 2 }, { ...base, at: 1 }, { ...base, p: "pl-b" }, { ...base, as: "brokerage" }, { ...base, a: { type: "claim_airdrop_now" } }];
    expect(new Set([base, ...others].map(entryLine)).size).toBe(others.length + 1);
    expect(entryLine({ ...base, a: { type: "wait", x: [undefined, NaN, "a\u2028\"b"] } as unknown as LiveAction })).toBe('{"a":{"type":"wait","x":[null,null,"a\u2028\\"b"]},"at":0,"k":"order","n":1,"p":"pl-a"}');
  });
});

describe("names", () => {
  it("a cut is named by its day and its own bytes", () => {
    expect(cutName({ day: 45, sha: "0123456789abcdef".repeat(4) })).toBe("45-0123456789abcdef");
  });

  it("the world build is a hash of its own, the same each time", () => {
    expect(worldBuild()).toMatch(/^[0-9a-f]{16}$/);
    expect(worldBuild()).toBe(worldBuild());
    expect(worldBuild()).not.toBe(replayBuild());
  });
});

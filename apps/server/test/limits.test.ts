import { afterEach, describe, expect, it } from "vitest";
import { BUDGET, type LiveAction } from "../../web/src/live.js";
import { openLog } from "../src/log.js";
import { NAME_TAKEN } from "../../web/src/names.js";
import { memoryStore } from "../src/store/memory.js";
import { openHost, type Host } from "../src/world/host.js";
import { limits, PER_MINUTE, type DayCount } from "../src/world/limits.js";
import { fakeClock, smallWorld } from "./kit.js";

const WAIT: LiveAction = { type: "wait" };
const LIST: LiveAction = { type: "set_standing_orders", orders: [] };
const JOIN: LiveAction = { type: "join", name: "Limit Freight", hub: "DAL" };
const none = (): DayCount => ({ all: 0, lists: 0, joins: 0 });

describe("an account's orders", () => {
  it("in a game day: a thousand, a hundred lists of standing orders and three joins among them, counted from the list", () => {
    expect([BUDGET.perDay, BUDGET.lists, BUDGET.joins, PER_MINUTE]).toEqual([1_000, 100, 3, 60]);
    const before: Record<number, DayCount> = { 1: { all: 999, lists: 0, joins: 0 }, 2: { all: 500, lists: 99, joins: 0 }, 3: { all: 2, lists: 0, joins: 2 } };
    const r = limits((account) => before[account] ?? none());
    for (const [account, a, word] of [[1, WAIT, "1,000 orders"], [2, LIST, "standing orders 100 times"], [3, JOIN, "start a company 3 times"]] as const) {
      expect(r.over(account, a, 0)).toBeNull();
      r.took(account, a, 0);
      expect(r.over(account, a, 0), word).toContain(word);
      expect(r.over(account, a, 0)).toMatch(/^you've .*\. .* game time\.$/);
    }
    // The first can give nothing more today; the others still can, but not more of the same; and a fourth is its own account.
    for (const a of [WAIT, LIST, JOIN]) expect(r.over(1, a, 0)).toContain("1,000 orders");
    expect([r.over(2, WAIT, 0), r.over(2, JOIN, 0), r.over(3, WAIT, 0), r.over(3, LIST, 0), r.over(4, JOIN, 0)]).toEqual([null, null, null, null, null]);
    // The next day starts from what the list has of it.
    before[1] = none();
    r.newDay();
    expect(r.over(1, WAIT, 0)).toBeNull();
    expect(r.over(2, LIST, 0)).toBeNull();
  });

  it("reads each account's count once a day, and counts an order it took once, whenever it reads", () => {
    const list: number[] = [];
    let reads = 0;
    const r = limits((account) => (reads++, { ...none(), all: list.filter((x) => x === account).length }));
    for (let i = 0; i < 10; i++) {
      expect(r.over(1, WAIT, i * 60_000)).toBeNull();
      list.push(1);
      r.took(1, WAIT, i * 60_000);
    }
    expect(reads).toBe(1);
    // An order of the hour that ended the day: the new day's count isn't there yet, and will have it from the list.
    r.newDay();
    list.push(1);
    r.took(1, WAIT, 600_000);
    list.push(...Array<number>(988).fill(1));
    expect(r.over(1, WAIT, 3_600_000)).toBeNull(); // 999 in the list
    expect(reads).toBe(2);
    list.push(1);
    r.took(1, WAIT, 3_600_000);
    expect(r.over(1, WAIT, 7_200_000)).toContain("1,000 orders");
  });

  it("in a real minute: sixty, and room again as each one is a minute old", () => {
    const r = limits(none);
    for (let i = 0; i < 60; i++) {
      expect(r.over(1, WAIT, 1_000 + i * 100)).toBeNull();
      r.took(1, WAIT, 1_000 + i * 100);
    }
    expect(r.over(1, WAIT, 7_000)).toBe("you've sent 60 orders in the last minute, and that's the most the game takes from one player. Wait a moment, and then send this one again.");
    expect(r.over(2, WAIT, 7_000)).toBeNull();
    expect(r.over(1, WAIT, 60_999)).not.toBeNull();
    expect(r.over(1, WAIT, 61_000)).toBeNull();
    r.took(1, WAIT, 61_000);
    expect(r.over(1, WAIT, 61_000)).not.toBeNull();
    expect(r.over(1, WAIT, 61_100)).toBeNull();
    // A clock set back by an hour doesn't hold anyone for that hour.
    expect(r.over(1, WAIT, 61_000 - 3_600_000)).toBeNull();
  });
});

describe("the limits of a world that runs", () => {
  const hosts: Host[] = [];
  afterEach(async () => void (await Promise.all(hosts.splice(0).map((h) => h.stop()))));

  it("hold after a restart, count what the engine refused, and end with the game day", async () => {
    const clock = fakeClock();
    const store = memoryStore();
    store.create(smallWorld());
    const open = async (at = store) => {
      const h = await openHost(at, { now: clock.now, build: "b1", log: openLog({ echo: null }), opensAt: 0 });
      hosts.push(h);
      expect(await h.ready()).toBe("open");
      return h;
    };
    let k = 0;
    const who = { account: 7, player: "pl-limit-07" };
    const send = (h: Host, a: LiveAction) => h.order(who, { cid: `cid-${String(k++).padStart(6, "0")}`, a });
    let h = await open();
    const nowhere: LiveAction = { ...JOIN, hub: "NOPE" };
    for (let i = 0; i < 3; i++) expect(await send(h, nowhere)).toMatchObject({ code: "engine" });
    expect(await send(h, JOIN)).toEqual({ ok: false, code: "rate", reason: expect.stringContaining("start a company 3 times") });
    expect(store.head()).toBe(3);

    // The program stops at once, and another opens what it left.
    const left = store.crashed();
    h = await open(left);
    expect(await send(h, JOIN)).toMatchObject({ code: "rate" });
    clock.addHours(23);
    expect(await send(h, JOIN)).toMatchObject({ code: "rate" });
    // An order that comes at midnight is the new day's, whether or not the world had taken its step before.
    clock.addHours(1);
    expect(await send(h, JOIN)).toEqual({ ok: true, n: 3 + 24 + 1, at: 1_440 });

    for (let i = 0; i < 59; i++) expect(await send(h, WAIT)).toMatchObject({ ok: true });
    const full = left.head();
    expect(await send(h, WAIT)).toEqual({ ok: false, code: "rate", reason: expect.stringContaining("60 orders in the last minute") });
    expect(left.head()).toBe(full);
    clock.add(60_000);
    expect(await send(h, WAIT)).toMatchObject({ ok: true });

    // Another account may start one of any name but that one's, however it is typed: a join with a taken name is refused before it has an entry.
    const ben = { account: 8, player: "pl-limit-08" };
    const as = (name: string) => h.order(ben, { cid: `cid-${String(k++).padStart(6, "0")}`, a: { ...JOIN, name } as LiveAction });
    const before = left.head();
    for (let i = 0; i < 5; i++) expect(await as(["Limit Freight", " limit  freight ", "LIMIT FREIGHT", "Limit freight", "limit\tFreight"][i]!)).toEqual({ ok: false, code: "shape", reason: NAME_TAKEN });
    expect(left.head()).toBe(before);
    expect(await as("Limit Freight 2")).toMatchObject({ ok: true });

    // Opened once more, now from the day's cut: only the joins since midnight count, and this one is refused for the company.
    h = await open(left.crashed());
    expect(await send(h, JOIN)).toMatchObject({ code: "one-company" });
  }, 120_000);
});

import { readdirSync, truncateSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { Replica } from "../../web/src/shared/replica.js";
import { cutName, type CutRef, type DayMark, type Entry, type OrderReply, type ServerMsg } from "../../web/src/shared/wire.js";
import { ACCOUNTS_FILE, openAccounts } from "../src/accounts/accounts.js";
import type { Accounts } from "../src/accounts/types.js";
import { openLog } from "../src/log.js";
import { backup, restore } from "../src/store/backup.js";
import { worldDir } from "../src/store/files.js";
import { memoryStore } from "../src/store/memory.js";
import { sqliteStore } from "../src/store/sqlite.js";
import { StoreError, type WorldStore } from "../src/store/types.js";
import { openHost, type Host } from "../src/world/host.js";
import type { Caller, OpenHost } from "../src/world/types.js";
import { fakeClock, play, PLAYERS, smallWorld, tempDir, type FakeClock } from "./kit.js";

/** The server's parts together: the world's loop on the store on disk, its backups, and the accounts that play in it. */

const INFO = smallWorld({ world: "beta-1" });
const BUILD = "b1";
const DAY = 1_440;
const DAYS = 3;
const MIN = INFO.msPerGameHour / 60;
const TWO = PLAYERS.slice(0, 2);
type Order = Extract<Entry, { k: "order" }>;

const undo: (() => unknown)[] = [];
afterEach(async () => {
  for (const f of undo.splice(0).reverse()) await f();
});
const folder = (): string => {
  const t = tempDir();
  undo.push(t.remove);
  return t.dir;
};

type Said = { event: string; [k: string]: unknown };
async function open(store: WorldStore, clock: FakeClock, said: Said[] = []): Promise<Host> {
  const opener = openHost satisfies OpenHost;
  const h = await opener(store, { now: clock.now, build: BUILD, opensAt: 0, log: openLog({ echo: (l) => void said.push(JSON.parse(l) as Said) }) });
  undo.push(() => h.stop());
  return h;
}
const made = <S extends WorldStore>(s: S): S => {
  s.create(INFO);
  return s;
};
const disk = (data: string) => sqliteStore(worldDir(data, INFO.world));
const all = (s: WorldStore): Entry[] => s.read(0, 1e6);
const caller = (p: string): Caller => ({ account: TWO.indexOf(p) + 1, player: p });
/** The list's orders from one game minute up to another, sent at their minutes; then the clock is at the later one, and the hours are taken. */
async function send(h: Host, clock: FakeClock, from: number, to: number): Promise<OrderReply[]> {
  const got: OrderReply[] = [];
  for (const e of orders.filter((x) => x.at >= from && x.at < to)) {
    clock.set(Math.max(clock.now(), e.at * MIN));
    got.push(await h.order(caller(e.p), { cid: `cid-${String(e.n).padStart(6, "0")}`, a: e.a, ...(e.as ? { as: e.as } : {}) }));
  }
  clock.set(to * MIN);
  h.beat();
  return got;
}

/** A new account, signed in. */
const signIn = (a: Accounts, label: string): { token: string; account: number } => {
  const r = a.redeem(a.invite({ label }).code);
  if ("refused" in r) throw new Error(r.refused);
  return { token: r.token, account: r.caller.account };
};

/** Two players' orders over three days and six hours, and what a host on the store in memory makes of them. */
let orders: Order[];
let until: number;
let want: { list: Entry[]; marks: DayMark[]; answers: OrderReply[] };
beforeAll(async () => {
  const list = play(Replica.fresh(INFO, BUILD), { hours: DAYS * 24 + 6, players: TWO });
  orders = list.filter((e): e is Order => e.k === "order");
  until = DAYS * DAY + 360;
  const clock = fakeClock();
  const s = made(memoryStore());
  const h = await open(s, clock);
  await h.ready();
  const answers = await send(h, clock, 0, until);
  want = { list: all(s), marks: s.days(99), answers };
  expect(want.list).toEqual(list);
  expect(want.marks).toHaveLength(DAYS);
  expect(new Set(answers.map((r) => r.ok))).toEqual(new Set([true, false]));
}, 60_000);

describe("the world's loop on the disk", () => {
  it("makes the list, the answers and the days it makes in memory, stopped and opened again on the way", async () => {
    const data = folder();
    const clock = fakeClock();
    const first = made(disk(data));
    const h = await open(first, clock);
    await h.ready();
    const some = DAY + 500; // in the middle of the second day
    const answers = await send(h, clock, 0, some);
    await h.stop();
    expect(() => first.head()).toThrow("closed");

    const store = disk(data);
    expect(store.days(99)).toEqual(want.marks.slice(0, 1));
    const said: Said[] = [];
    const g = await open(store, clock, said);
    expect(await g.ready()).toBe("open");
    expect(said.find((l) => l.event === "loaded")).toMatchObject({ from: want.marks[0]!.n });
    answers.push(...(await send(g, clock, some, until)));
    expect(all(store)).toEqual(want.list);
    expect(store.days(99)).toEqual(want.marks);
    expect(answers).toEqual(want.answers);
    await g.stop();

    // And once more, with nothing to do but look.
    const last = disk(data);
    const f = await open(last, clock);
    expect(await f.ready()).toBe("open");
    expect([last.head(), last.days(99)]).toEqual([want.list.length, want.marks]);
    expect((await f.start(caller(TWO[0]!))).cut).toMatchObject(want.marks[DAYS - 1]!);
  }, 60_000);

  it("a world that is running can't be opened a second time, and can be once it has stopped", async () => {
    const data = folder();
    const h = await open(made(disk(data)), fakeClock());
    await h.ready();
    expect(() => disk(data)).toThrow("open already");
    await h.stop();
    const store = disk(data);
    expect(store.info()).toEqual(INFO);
    store.close();
  });
});

describe("a backup of a running world", () => {
  it("restored into a new folder, opens at the same entry with the same days, goes on the same way, and lets its accounts in", async () => {
    const dir = folder();
    const data = join(dir, "data");
    const clock = fakeClock();
    const store = made(disk(data));
    const accounts = openAccounts(join(data, ACCOUNTS_FILE));
    undo.push(() => accounts.close());
    const one = signIn(accounts, "Ada");
    const player = accounts.playerIn(INFO.world, one.account);
    const h = await open(store, clock);
    await h.ready();
    const some = 2 * DAY + 300;
    await send(h, clock, 0, some);

    const from = backup({ data, to: join(dir, "kept") }).dir;
    const head = store.head();
    const days = store.days(99);
    const into = join(dir, "back");
    expect((await restore({ from, into, build: BUILD })).worlds).toMatchObject([{ world: INFO.world, head, cutDay: 2, listDays: 2 }]);
    expect(readdirSync(worldDir(into, INFO.world)).sort()).toEqual(["cuts", "world.sqlite"]);

    const back = disk(into);
    const at = fakeClock(clock.now());
    const g = await open(back, at);
    expect(await g.ready()).toBe("open");
    expect([back.head(), back.days(99), g.status().minute]).toEqual([head, days, h.status().minute]);
    expect(all(back)).toEqual(all(store));
    // Both take what comes next.
    await send(h, clock, some, until);
    await send(g, at, some, until);
    for (const s of [store, back]) expect([all(s), s.days(99)]).toEqual([want.list, want.marks]);

    const again = openAccounts(join(into, ACCOUNTS_FILE));
    undo.push(() => again.close());
    expect(again.session(one.token)).toEqual({ status: "active", account: one.account });
    expect(again.playerIn(INFO.world, one.account)).toBe(player);
  }, 60_000);
});

describe("an account in a world", () => {
  it("signs in with its invite, and its orders are taken as its own player's", async () => {
    const data = folder();
    const clock = fakeClock();
    const store = made(disk(data));
    const accounts = openAccounts(join(data, ACCOUNTS_FILE));
    undo.push(() => accounts.close());
    const h = await open(store, clock);
    await h.ready();
    /** Who an order is from, as its session says. */
    const who = (token: string): Caller | null => {
      const s = accounts.session(token);
      return s?.status === "active" ? { account: s.account, player: accounts.playerIn(INFO.world, s.account) } : null;
    };
    const [ada, ben] = ["Ada", "Ben"].map((label) => signIn(accounts, label));
    const join1 = { cid: "cid-join-1", a: { type: "join", name: "Lantern Freight", hub: "DAL", look: "f" } } as const;
    expect(await h.order(who(ada!.token)!, join1)).toEqual({ ok: true, n: 1, at: 0 });
    expect(await h.order(who(ben!.token)!, { ...join1, a: { ...join1.a, name: "Second Lantern Freight" } })).toEqual({ ok: true, n: 2, at: 0 });
    const players = [ada, ben].map((x) => accounts.playerIn(INFO.world, x!.account));
    expect(all(store).map((e) => e.k === "order" && e.p)).toEqual(players);
    expect((await h.start(who(ada!.token)!)).me).toEqual({ player: players[0] });
    expect([ada, ben].map((x) => store.byCid(x!.account, "cid-join-1")!.n)).toEqual([1, 2]);
    expect(store.countSince(ada!.account, 0)).toEqual({ all: 1, lists: 0, joins: 1 });
    // The same person on another device has the same company. Suspended, there is nobody to give an order for.
    const r = accounts.redeem(accounts.invite({ label: "", account: ada!.account }).code);
    const second = who((r as { token: string }).token)!;
    expect(await h.order(second, { cid: "cid-join-2", a: join1.a })).toMatchObject({ ok: false, code: "one-company" });
    accounts.suspend(ada!.account, "a test");
    expect([who(ada!.token), who(ben!.token)?.player]).toEqual([null, players[1]]);
    expect(JSON.stringify(all(store))).not.toMatch(/Ada|Ben|account/);
  });
});

describe("a start whose newest cuts are damaged", () => {
  /** The kept store of a world that ran to its fourth day, `harm`ed: each named day's cut loses its last bytes. */
  interface Kind {
    name: string;
    make(harm: readonly number[]): Promise<{ store: WorldStore; bad: CutRef[] }>;
  }
  const ran = async (store: WorldStore): Promise<void> => {
    const clock = fakeClock();
    const h = await open(made(store), clock);
    await h.ready();
    await send(h, clock, 0, until);
    await h.stop();
  };
  const KINDS: Kind[] = [
    {
      name: "in memory",
      make: async (harm) => {
        const s = memoryStore();
        await ran(s);
        const left = s.crashed();
        const bad = left.cuts().filter((c) => harm.includes(c.day));
        const cutBody: WorldStore["cutBody"] = (ref) => {
          if (bad.some((c) => c.sha === ref.sha)) throw new StoreError("damaged", `day ${ref.day}'s cut isn't there whole`);
          return left.cutBody(ref);
        };
        return { store: { ...left, cutBody }, bad };
      },
    },
    {
      name: "on disk",
      make: async (harm) => {
        const data = folder();
        await ran(disk(data));
        const store = disk(data);
        const bad = store.cuts().filter((c) => harm.includes(c.day));
        for (const c of bad) truncateSync(join(worldDir(data, INFO.world), "cuts", `${cutName(c)}.gz`), c.bytes - 9);
        return { store, bad };
      },
    },
  ];
  for (const { name, make } of KINDS)
    it(`goes from the next older one, and from the first entry when there is none; no page is given one that is damaged, ${name}`, async () => {
      for (const harm of [[3], [3, 2], [3, 2, 1]]) {
        const { store, bad } = await make(harm);
        expect(bad.map((c) => c.day)).toEqual(harm);
        const older = store.cuts().find((c) => !harm.includes(c.day)) ?? null;
        const clock = fakeClock(until * MIN);
        const said: Said[] = [];
        // Pages start before the host has read a cut, while it replays the list, and on either side of the new cut's keeping:
        // each is given a cut that is whole, or none.
        const starts: Promise<CutRef | null>[] = [];
        const look = (): unknown => starts.push(h.start(caller(TWO[0]!)).then((s) => s.cut));
        const read: WorldStore["read"] = (n, limit) => (look(), store.read(n, limit));
        const addCut: WorldStore["addCut"] = (ref, gz) => (look(), store.addCut(ref, gz), look(), undefined);
        const h: Host = await open({ ...store, read, addCut }, clock, said);
        look();
        const heard: ServerMsg[] = [];
        h.subscribe((m) => void (m.m === "day" && heard.push(m)));
        expect(await h.ready()).toBe("open");
        look();
        const given = await Promise.all(starts);
        const made = given.at(-1)!;
        expect(made).toMatchObject(want.marks[2]!);
        // The last two: once the new one is kept, and once the world is open.
        expect(given.length).toBeGreaterThanOrEqual(6);
        expect(given.map((c) => c?.sha ?? null)).toEqual(given.map((_, i) => (i >= given.length - 2 ? made.sha : (older?.sha ?? null))));
        expect(heard).toEqual([{ m: "day", d: want.marks[2], cut: made }]);

        expect(said.find((l) => l.event === "loaded")).toMatchObject({ from: older?.n ?? 0, n: want.list.length });
        expect(new Set(said.filter((l) => l.event === "error").map((l) => l.where))).toEqual(new Set(harm.map((d) => `the cut of day ${d} by build ${BUILD}`)));
        expect([all(store), store.days(99)]).toEqual([want.list, want.marks]);
        const page = await Replica.fromCut(INFO, made, gunzipSync(store.cutBody(made)).toString("utf8"), { build: BUILD });
        expect(page.n).toBe(want.marks[2]!.n);
        await h.stop();
      }
    }, 120_000);
});

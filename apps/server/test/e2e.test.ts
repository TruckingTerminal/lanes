import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { askOf, hubOpen, type Company, type World } from "@lanes/engine";
import type { LiveAction } from "../../web/src/live.js";
import { markOf, Replica, WORLD_BUILD, type Applied } from "../../web/src/shared/replica.js";
import type { DayMark, Entry, OrderReply } from "../../web/src/shared/wire.js";
import { setPageLevers } from "../../web/test/gamerun.js";
import { worldDir } from "../src/store/files.js";
import { sqliteStore } from "../src/store/sqlite.js";
import type { StoredReport, WorldStore } from "../src/store/types.js";
import { chance, fakeClock, openLoads, PLAYERS, scriptedOrder, smallWorld, type FakeClock } from "./kit.js";
import { Browser, Page, Phone } from "./pages.js";
import { folder, later, pause, site, START, takeDown, type Said, type Site } from "./web.js";

/**
 * The whole thing: a real server on a port, with its world and its accounts on disk, six players and four pages over ten game
 * days. The clock is the test's own and runs as fast as the server and the pages follow. The players send their orders as
 * they come, several at once, from a page or without one. On the way the server is stopped and started again twice, one page
 * loses its connection for a day, and one for three. Then every page has to have come to the server's own world at the end of
 * every day it saw, and so does a world made anew from the server's list.
 */

const DAY = 1_440;
const DAYS = 10;
const SEED = 4_242;
const PER_DAY = 20;
const INFO = smallWorld({ world: "e2e", seed: SEED, epochMs: START });
const HOUR_MS = INFO.msPerGameHour;
/** A game minute of a day. */
const at = (day: number, hour = 0, minute = 0): number => day * DAY + hour * 60 + minute;

const STOPPED = at(2, 11, 20);
const STARTED = STOPPED + 100;
const DROPPED = at(3, 6, 10);
const RESTORED = DROPPED + DAY;
const JOINS = at(5, 9, 5);
const LEAVES = at(5, 12, 30);
const RETURNS = LEAVES + 3 * DAY;
const OUTAGE = at(8, 18, 20);
const OUT_HOURS = 30;

type Order = Extract<Entry, { k: "order" }>;
/** An order as it was sent: the game minute, and what came back. */
interface Sent {
  player: number;
  a: LiveAction;
  as?: "brokerage";
  minute: number;
  from: "page" | "phone";
  n: number;
  reply: OrderReply | null;
}

/** Waits until `ok`, and fails after `ms` with what it waited for. */
async function until(what: string, ok: () => boolean, ms = 20_000): Promise<void> {
  const end = performance.now() + ms;
  while (!ok()) {
    if (performance.now() > end) throw new Error(`it didn't come: ${what}`);
    await pause(2);
  }
}

class Run {
  readonly clock: FakeClock = fakeClock(START);
  readonly data = join(folder(), "data");
  /** The players' accounts, their other device each, and the pages by their players. */
  readonly phones: Phone[] = [];
  readonly players: string[] = [];
  readonly accounts: number[] = [];
  readonly pages = new Map<number, Page>();
  readonly sent: Sent[] = [];
  /** The orders that were turned away before the engine saw them, and the entries that weren't in the server's file when their answer came. */
  readonly refused: string[] = [];
  readonly unwritten: number[] = [];
  readonly said: Said[] = [];
  /** The list's length when the server stopped, each time, and the page's words for an order given meanwhile. */
  readonly stops: number[] = [];
  readonly whileAway: string[] = [];
  /** The real time of the whole game days that were skipped (ms). */
  skippedMs = 0;
  first!: Page;
  x!: Site;
  private file: WorldStore | null = null;
  private port = 0;

  /** The game minute it is. */
  get minute(): number {
    return Math.floor((this.clock.now() - START - this.skippedMs) / (HOUR_MS / 60));
  }
  private setMinute(m: number): void {
    this.clock.set(Math.max(this.clock.now(), START + this.skippedMs + m * (HOUR_MS / 60)));
  }

  async start(): Promise<void> {
    const dir = worldDir(this.data, INFO.world);
    if (!this.port) {
      const s = sqliteStore(dir);
      s.create({ ...INFO, opensAt: 0 } as typeof INFO);
      s.close();
    }
    this.x = await site({ data: this.data, make: false, clock: this.clock, build: WORLD_BUILD, env: { LANES_PORT: String(this.port) } });
    this.port = this.x.s.port;
    this.file = sqliteStore(dir, { readOnly: true });
    expect(await this.x.s.host.ready()).toBe("open");
  }
  async stop(): Promise<void> {
    await this.x.s.stop();
    this.file!.close();
    this.said.push(...this.x.said);
    const s = sqliteStore(worldDir(this.data, INFO.world), { readOnly: true });
    this.stops.push(s.head());
    s.close();
    await until("the pages to see that the server is gone", () => [...this.pages.values()].every((p) => p.world.trouble === "offline"));
  }

  /** A browser of the player's, signed in with a link of its own. */
  async browser(i: number): Promise<Browser> {
    const { code } = this.x.accounts.invite(i in this.accounts ? { label: "", account: this.accounts[i] } : { label: `Player ${i + 1}` });
    const b = new Browser(this.x.base);
    expect(await b.link().signIn(code)).toEqual({ ok: true });
    this.accounts[i] ??= this.x.accounts.list().at(-1)!.account;
    this.players[i] = (await b.link().me())!.player;
    return b;
  }
  async page(i: number): Promise<Page> {
    const p = await Page.open(await this.browser(i), { mono: this.clock.now, link: { orderWaitsMs: [50, 200, 500], streamWaitsMs: [20, 40, 80] } });
    later(() => p.close());
    this.pages.set(i, p);
    return p;
  }

  async drop(i: number): Promise<void> {
    const p = this.pages.get(i)!;
    p.browser.drop();
    await until("the page to see that its connection is gone", () => p.world.trouble === "offline");
  }

  /** The pages whose connection is there have everything the server has. */
  async settled(only?: Page): Promise<void> {
    const { minute } = this.x.s.host.status();
    for (const p of only ? [only] : this.pages.values()) {
      if (p.browser.isUp) await until(`a page at ${minute}`, () => p.w.t === minute && p.world.writer && p.world.trouble === null && p.world.pending().length === 0);
    }
  }
  /** Every page that is there has compared the day that ended last. */
  async compared(day: number): Promise<void> {
    for (const p of this.pages.values()) if (p.browser.isUp) await until(`a page's comparison of day ${day}`, () => p.days.some((d) => d.mine.day === day));
  }

  /** One order, from the player's page when it is there and else without one. */
  private async send(i: number, a: LiveAction, as?: "brokerage"): Promise<void> {
    const page = this.pages.get(i);
    // A page doesn't send for a second brokerage at all.
    const byPage = page?.world.writer && (a.type === "join" || this.sent.length % 4 !== 0) && !(a.type === "form_brokerage" && page.world.brokerage);
    const from = byPage ? "page" : "phone";
    const s: Sent = { player: i, a, ...(as ? { as } : {}), minute: this.minute, from, n: 0, reply: null };
    this.sent.push(s);
    try {
      if (from === "page") s.n = await page!.submit(a, as);
      else {
        s.reply = await this.phones[i]!.order(a, as);
        s.n = s.reply.n ?? 0;
      }
    } catch (e) {
      this.refused.push(`${a.type}: ${(e as Error).message}`);
      return;
    }
    if (!s.n) return void this.refused.push(`${a.type}: ${JSON.stringify(s.reply)}`);
    const e = this.file!.read(s.n - 1, 1)[0];
    if (e?.k !== "order" || e.p !== this.players[i] || e.a.type !== a.type) this.unwritten.push(s.n);
  }

  /** The orders a player gives in the hour that begins, by the minute, read off the world on the first page. */
  private plan(i: number, w: World, board: ReturnType<typeof openLoads>, hours: number): { minute: number; a: LiveAction; as?: "brokerage" }[] {
    const [day, hour] = [Math.floor(hours / 24), hours % 24];
    const c = this.companyOf(i, w);
    if (!c) {
      const starters = w.net.starterIdx.filter((h) => hubOpen(w, h)).map((h) => w.net.hubs[h]!.id);
      return day === 0 && hour === i ? [{ minute: 5 + i, a: { type: "join", name: `Company ${i + 1}`, hub: starters[i % starters.length]!, look: i % 2 ? "f" : "m" } }] : [];
    }
    const out: { minute: number; a: LiveAction; as?: "brokerage" }[] = [];
    const of = (what: string, j: number): number => chance(PLAYERS[i]!, day, what, j, SEED);
    // At one minute of the hour for all players, or at one of its own.
    const minute = (j: number): number => (j % 2 ? 15 * Math.floor(of("quarter", j) * 4) : Math.floor(of("minute", j) * 60));
    for (let j = 0; j < PER_DAY; j++) {
      if (Math.floor(of("hour", j) * 24) !== hour) continue;
      const reader = { w, carrier: () => c } as unknown as Replica;
      const { a, as } = scriptedOrder(reader, PLAYERS[i]!, i, of("what", j) * 0.94, board);
      out.push({ minute: minute(j), a, ...(as ? { as } : {}) });
    }
    // Three times a day, a truck that waits is sent for a load on the board near it.
    if (hour === 7 || hour === 13 || hour === 19) {
      const { a } = scriptedOrder({ w, carrier: () => c } as unknown as Replica, PLAYERS[i]!, i, 0.45, board);
      if (a.type === "book_load") out.push({ minute: 20, a });
    }
    // A dispatcher of its own, from the second day on, until it has one.
    if (day >= 1 && hour === 8 + i && !(w.staffByCompany.get(c.id) ?? []).some((s) => s.kind === "dispatcher")) {
      const s = w.staff.filter((x) => x.companyId === 0 && x.status === "pool" && x.kind === "dispatcher")[i];
      if (s) out.push({ minute: 30, a: { type: "offer_staff", staffId: s.id, pay: Math.ceil(askOf(w, c, s)) } });
    }
    // A truck that is out on the road can't be sent anywhere else.
    const out1 = (w.trucksByCompany.get(c.id) ?? []).find((t) => t.status === "loaded");
    if (hour === 14 && out1) out.push({ minute: 40, a: { type: "reposition_truck", truckId: out1.id, hubId: "DAL" } });
    return out;
  }
  companyOf(i: number, w: World): Company | undefined {
    return w.companies.find((c) => c.strategy === `player:${this.players[i]}`);
  }

  /** Plays on to a game minute. */
  async to(end: number): Promise<void> {
    while (this.minute < end) {
      const hour = Math.floor(this.minute / 60);
      const next = Math.min(end, (hour + 1) * 60);
      const { w } = this.first;
      const board = openLoads(w);
      const byMinute = new Map<number, (() => Promise<void>)[]>();
      this.phones.forEach((_, i) => {
        for (const { minute, a, as } of this.plan(i, w, board, hour)) {
          const m = hour * 60 + minute;
          if (m >= this.minute && m < next) byMinute.set(m, [...(byMinute.get(m) ?? []), () => this.send(i, a, as)]);
        }
      });
      for (const m of [...byMinute.keys()].sort((a, b) => a - b)) {
        this.setMinute(m);
        await Promise.all(byMinute.get(m)!.map((go) => go()));
      }
      this.setMinute(next);
      if (next % 60 !== 0) continue;
      // Every third hour's step is left for the order after it to bring, or for the host's own look at the clock.
      if (hour % 3 === 0 && next < end && next % DAY !== 0) continue;
      this.x.s.host.beat();
      if (next % DAY === 0) await this.compared(next / DAY);
      await this.settled(this.first);
    }
    await this.settled();
  }

  /** The server is away for so many game minutes; the clock runs on. */
  async away(minutes: number): Promise<void> {
    await this.stop();
    const page = this.first;
    this.whileAway.push(await page.submit({ type: "set_night_stop", choice: "town" }).then(() => "sent", (e: Error) => e.message));
    this.clock.addMinutes(minutes);
    await this.start();
  }
}

const back = setPageLevers({ "unlockLadder.layers.brokerage.afterDays": 0, "token.staking.roles.broker": 500, "permits.brokerLicenseRenewalFd": 100 });
let run: Run;
let list: Entry[];
let marks: DayMark[];
let reports: StoredReport[];
/** What each entry does, and each day's end, in a world made anew from the list. */
const did = new Map<number, Applied>();
const anew: DayMark[] = [];

const DROPS = 1; // the page that loses its connection for a day
const LEFT = 2; // the one that is away for three
const LATE = 4; // the one that opens on day 5

beforeAll(async () => {
  run = new Run();
  await run.start();
  for (let i = 0; i < PLAYERS.length; i++) run.phones.push(new Phone(await run.browser(i), `phone-${i + 1}`));
  run.first = await run.page(0);
  await run.page(DROPS);
  await run.page(LEFT);

  await run.to(STOPPED);
  await run.away(STARTED - STOPPED);
  await run.settled();

  await run.to(DROPPED);
  await run.drop(DROPS);
  await run.to(RESTORED);
  run.pages.get(DROPS)!.browser.back();
  await run.settled();

  await run.to(JOINS);
  await run.page(LATE);
  await run.to(LEAVES);
  await run.drop(LEFT);
  await run.to(RETURNS);
  run.pages.get(LEFT)!.browser.back();
  await run.settled();

  await run.to(OUTAGE);
  run.skippedMs = 24 * HOUR_MS;
  await run.away(OUT_HOURS * 60);
  await run.settled();
  await run.to(DAYS * DAY);
  await run.stop();

  const store = sqliteStore(worldDir(run.data, INFO.world), { readOnly: true });
  list = store.read(0, 1e6);
  marks = store.days(99);
  reports = store.reports(99);
  store.close();
  const r = Replica.fresh(INFO);
  for (const e of list) {
    const done = r.apply(e);
    did.set(e.n, done);
    if (done.k === "hour" && done.day !== null) anew.push(await markOf(r.cutText()));
  }
}, 300_000);
afterAll(async () => {
  await takeDown();
  back();
});

const upTo = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const page = (i: number): Page => run.pages.get(i)!;
const orders = (): Order[] => list.filter((e): e is Order => e.k === "order");
/** How many orders of a type the engine took, or refused. */
const seen = (type: string, ok: boolean, as?: string): number => orders().filter((e) => e.a.type === type && e.as === as && (did.get(e.n) as { ok: boolean }).ok === ok).length;

describe("ten game days of a server, six players and four pages", () => {
  it("are busy: every kind of order goes through, and the engine refuses some", () => {
    expect(seen("join", true)).toBe(PLAYERS.length);
    for (const type of ["place_bid", "book_load", "offer_staff", "set_standing_orders", "form_brokerage"]) expect(seen(type, true), type).toBeGreaterThan(0);
    expect(seen("set_standing_orders", true, "brokerage")).toBeGreaterThan(0);
    for (const type of ["buy_asset", "reposition_truck", "form_brokerage"]) expect(seen(type, false), type).toBeGreaterThan(0);
    expect(run.sent.filter((s) => s.from === "page").length).toBeGreaterThan(200);
    expect(run.sent.filter((s) => s.from === "phone").length).toBeGreaterThan(200);
  });

  it("the server marks every day, and a world made anew from its list has the same hashes", () => {
    expect(marks.map((d) => [d.day, d.t])).toEqual(upTo(1, DAYS).map((d) => [d, d * DAY]));
    expect(anew).toEqual(marks);
  });

  it("every page comes to the server's world at the end of every day it saw, and none reports a difference", () => {
    const days: [number, number[]][] = [
      [0, upTo(1, DAYS)],
      [DROPS, upTo(1, DAYS)],
      [LEFT, [1, 2, 3, 4, 5, 9, 10]],
      [LATE, upTo(6, DAYS)],
    ];
    for (const [i, saw] of days) {
      expect(page(i).days.map((d) => d.mine.day), `page ${i + 1}`).toEqual(saw);
      expect(page(i).days.map((d) => d.mine), `page ${i + 1}`).toEqual(marks.filter((d) => saw.includes(d.day)));
      expect(page(i).days.every((d) => d.same)).toBe(true);
      expect(page(i).browser.count("/api/diverged")).toBe(0);
      expect(page(i).world.broken).toBeNull();
      expect(page(i).backs).toEqual([]);
    }
    expect(reports).toEqual([]);
    expect(run.said.filter((l) => l.event === "error" || l.event === "diverged" || l.event === "slow-reader")).toEqual([]);
  });

  it("a page makes its world once, and again only after three days away; from the first entry, or from the newest cut", () => {
    expect([0, DROPS, LEFT, LATE].map((i) => page(i).rebuilds)).toEqual([1, 1, 2, 1]);
    const cuts = (i: number): string[] => page(i).browser.asked.filter((a) => a.path.startsWith("/api/cut/")).map((a) => a.path.split("/").pop()!.split("-")[0]!);
    expect([0, DROPS, LEFT, LATE].map(cuts)).toEqual([[], [], ["8"], ["5"]]);
  });

  it("a stream begins with the entry after the last one the page had, and no entry is missing or comes twice", () => {
    const heard = [0, DROPS, LEFT, LATE].map((i) => page(i).browser.streams);
    for (const s of heard.flat()) expect(s).toMatchObject({ status: 200, gaps: 0, first: s.first === null ? null : s.after + 1 });
    // The first; one more for each time the server came back, or the connection did; and one from the cut after the days away.
    expect(heard.map((s) => s.length)).toEqual([3, 4, 5, 2]);
    // Each goes on where the one before it ended, but for the start from a cut.
    for (const [i, all] of heard.entries()) {
      all.slice(1).forEach((s, k) => {
        if (i === 2 && k === all.length - 3) expect(s.after).toBe(marks[7]!.n);
        else expect(s.after).toBe(all[k]!.last ?? all[k]!.after);
      });
    }
  });

  it("every order that was sent is in the list once, at its minute, on disk before its answer, and with the answer its sender got", () => {
    expect(run.refused).toEqual([]);
    expect(run.unwritten).toEqual([]);
    expect(run.sent.map((s) => s.n).sort((a, b) => a - b)).toEqual(orders().map((e) => e.n));
    for (const s of run.sent) {
      const e = list[s.n - 1] as Order;
      expect(e).toMatchObject({ k: "order", p: run.players[s.player], at: s.minute, a: s.a });
      expect(e.as).toBe(s.as);
      const done = did.get(s.n) as Extract<Applied, { k: "order" }>;
      const want = done.ok ? { ok: true } : { ok: false, reason: done.reason };
      if (s.reply) expect(s.reply).toMatchObject(want);
      else if (s.a.type !== "join") expect(page(s.player).results.get(s.n)).toEqual(want);
    }
  });

  it("the list has each hour once, and every order between the hour it fell in and the next", () => {
    let t = 0;
    const wrong: Entry[] = [];
    for (const e of list) {
      if (e.k === "hour" && e.t !== (t += 60)) wrong.push(e);
      if (e.k === "order" && !(e.at >= t && e.at < t + 60)) wrong.push(e);
    }
    expect(wrong).toEqual([]);
    expect(t).toBe(DAYS * DAY);
  });

  it("the hours of a short stop are played; of thirty missed ones a whole day is skipped and six are played", () => {
    const after = (n: number): Entry[] => {
      const rest = list.slice(n);
      return rest.slice(0, rest.findIndex((e) => e.k === "order"));
    };
    expect(run.whileAway).toHaveLength(2);
    for (const said of run.whileAway) expect(said).toContain("the connection to the game is down");
    const [short, long] = run.stops.map(after);
    expect(short!.slice(0, 2)).toEqual([at(2, 12), at(2, 13)].map((t, i) => ({ n: run.stops[0]! + 1 + i, k: "hour", t })));
    expect(list.filter((e) => e.k === "clock")).toEqual([{ n: run.stops[1]! + 1, k: "clock", epochMs: START + 24 * HOUR_MS }]);
    expect(long!.slice(0, 7).map((e) => (e.k === "hour" ? e.t : e.k))).toEqual(["clock", ...upTo(19, 24).map((h) => at(8, h))]);
    const away = run.said.filter((l) => l.event === "away");
    expect(away.map((l) => [l.daysSkipped, l.hoursToPlay])).toEqual([[0, 2], [1, 6]]);
  });
});

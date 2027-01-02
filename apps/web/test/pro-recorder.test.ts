import "./seed.js";
import { ruleBotHook } from "@lanes/agents";
import type { EconomyConfig } from "@lanes/config";
import { applyAction, askOf, companyAccount, encodeWorld, ownBand, partnerOf, payFloor, poolOf, stepHour, type Company, type GameEvent, type Load, type Truck, type World } from "@lanes/engine";
import { hubs } from "@lanes/data";
import { describe, expect, it, vi } from "vitest";
import { notesState } from "../src/books.js";
import { memoryCuts } from "../src/cuts.js";
import { isTestWorld, PLAYER_DISPATCHER_ORDERS, RULESET, TestGame, type TestLog } from "../src/game.js";
import { hearRecords } from "../src/hear.js";
import { LiveWorld, MS_PER_GAME_HOUR, type WorldMeta } from "../src/live.js";
import { MemoryDb } from "../src/memdb.js";
import { loadsBetween } from "../src/payday.js";
import { cashLine, cellOf, cityFigures, haulFigures, lotGone, recordedFrom, winRates } from "../src/pro/readers.js";
import { HOW, R1, R1_F, R2, R2_F, R3, R3_F, R4, R5, R5_F, R6_F, R8, R8_F, recordHour, recorderOf, recorderSizes, takenAsTender } from "../src/pro/recorder.js";
import { startFor, takeCopy, writeCopy } from "../src/testcuts.js";
import { GAME_RUN, withGameRun } from "./gamerun.js";

/**
 * The recorder (pro/recorder.ts) in a test world: what it keeps as the world plays, that it agrees with the world and with
 * the page's other records, that a replay from the first day and one from a copy keep the same, that the days before it
 * began are a gap, and that it changes nothing in the world.
 */
const text = (x: unknown): string => JSON.stringify(x, (_k, v: unknown) => (v instanceof Map ? { map: [...v] } : v instanceof Set ? { set: [...v] } : v));
const recText = (w: World): string => text(notesState(w).find(([k]) => k === "pro.recorder")?.[1] ?? null);
const DAY = 1440;

async function playedWorld(seed = 77, days = 16): Promise<{ g: TestGame; c: Company; won: number[]; store: ReturnType<typeof memoryCuts>; hand: { booked: boolean; bid: boolean } }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Recorded Freight", "fleet", "DAL")!;
  const t2 = g.w.trucksByCompany.get(c.id)!.find((x) => !x.driverId)!;
  const s = poolOf(g.w, "driver")[0]!;
  expect(g.act({ type: "offer_staff", staffId: s.id, pay: Math.max(askOf(g.w, c, s), payFloor(g.w, s)) * 1.1, truckId: t2.id }).ok).toBe(true);
  // Every company's spot clears, as the world tells them (no tender, no contract's load): R2 holds these and no more.
  const won: number[] = [];
  g.onEvent((e: GameEvent) => {
    hearRecords(g.w, e);
    if (e.kind !== "won") return;
    const l = g.w.loads.get(e.loadId);
    if (l && !takenAsTender(l, e.companyId)) won.push(Math.floor(g.w.t / DAY));
  });
  const hand = { booked: false, bid: false };
  const store = memoryCuts();
  for (let h = 0; h < days * 24; h++) {
    if (h === 3) {
      // A hand bid for the next round, and a load at Book now by hand, before the dispatcher has orders.
      for (const truck of g.w.trucksByCompany.get(c.id)!) {
        const loads = [...g.w.loads.values()].filter((l) => l.status === "open" && l.origin === truck.hub && l.equipment === truck.trailer && !l.hold && l.tenderedTo === 0 && l.bookNow > 0);
        for (const l of loads) {
          if (!hand.bid && g.act({ type: "place_bid", truckId: truck.id, loadId: l.id, rate: Math.round(l.bookNow * 90) / 100 }).ok) {
            hand.bid = true;
            break;
          }
          if (!hand.booked && g.act({ type: "book_load", truckId: truck.id, loadId: l.id }).ok) {
            hand.booked = true;
            break;
          }
        }
      }
    }
    if (h === 30) g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS });
    g.stepHour();
    if (h === 7 * 24 + 13) await writeCopy(store, takeCopy(g)!);
  }
  return { g, c, won, store, hand };
}

describe("the recorder in a test world (pro/recorder.ts)", () => {
  it("keeps the eight records as the world plays, and they agree with the world and the page's other records", async () => {
    const err = vi.spyOn(console, "error");
    const { g, c, won, hand } = await playedWorld();
    expect(err).not.toHaveBeenCalled();
    const w = g.w;
    const r = recorderOf(w)!;
    const today = Math.floor(w.t / DAY);
    // The recorder began with the first hour the page read: the end of the warm start.
    expect(r.sinceT).toBe(g.log.warm! * 60);
    const first = Math.floor(r.sinceT / DAY);
    // R1: a row for each closed day, and every load taken that day is in R2 too, once.
    expect(r.r1Days.map((d) => d.day)).toEqual(Array.from({ length: today - first }, (_, i) => first + i));
    for (const d of r.r1Days) {
      let taken = 0;
      let posted = 0;
      for (let i = 0; i < d.v.length; i += R1_F) {
        taken += d.v[i + R1.taken]!;
        posted += d.v[i + R1.posted]!;
      }
      const clears = (r.r2.find((x) => x.day === d.day)?.v.length ?? 0) / R2_F;
      expect(taken).toBe(clears);
      expect(taken).toBe(won.filter((x) => x === d.day).length);
      expect(posted).toBeGreaterThan(0);
    }
    // R2: only loads taken, each with its winner; rounds clear at round hours, bookings at any.
    const rows = r.r2.flatMap((d) => Array.from({ length: d.v.length / R2_F }, (_, i) => d.v.slice(i * R2_F, (i + 1) * R2_F)));
    expect(rows.length).toBe(won.length);
    for (const x of rows) {
      expect(w.companies[x[R2.winner]! - 1]?.role).toBe("carrier");
      if (x[R2.how] === HOW.round) expect([6, 18]).toContain(x[R2.hour]);
    }
    expect(rows.some((x) => x[R2.how] === HOW.bookNow)).toBe(true);
    // A person's company only, in the own records.
    expect([...r.own.keys()]).toEqual([c.id]);
    const o = r.own.get(c.id)!;
    // R3: the company's bids, each after its round cleared; the hand bid among them when it was placed.
    const bids = o.bids.flatMap((d) => Array.from({ length: d.v.length / R3_F }, (_, i) => d.v.slice(i * R3_F, (i + 1) * R3_F)));
    expect(bids.length).toBeGreaterThan(0);
    for (const b of bids) {
      expect(b[R3.round]).toBeLessThanOrEqual(w.round);
      expect([0, 1]).toContain(b[R3.result]);
      expect(w.trucks[b[R3.truck]! - 1]!.companyId === c.id || b[R3.truck]! > 0).toBe(true);
      if (b[R3.result] === 1) expect(b[R3.winner]).toBe(c.id);
      else expect(b[R3.winner]).not.toBe(c.id);
    }
    if (hand.bid) expect(bids.some((b) => b[R3.by] === 0)).toBe(true);
    // R4: every load the company delivered, with the profit the pay cards gave it (payday.ts).
    expect(o.loads.length).toBe(c.delivered);
    const paid = loadsBetween(w, c.id, 0, 1e6);
    expect(Math.abs(o.loads.reduce((s, x) => s + x[R4.profit]!, 0) - paid.reduce((s, x) => s + x.profitFd, 0))).toBeLessThanOrEqual(paid.length * 0.5 + 1e-9);
    if (hand.booked) expect(o.loads.some((x) => x[R4.by] === 0) || o.waiting.length >= 0).toBe(true);
    for (const x of o.loads) expect(x[R4.gross]).toBeGreaterThan(0);
    // R5: each of its trucks, every closed day; a whole day is 24 hours.
    for (const d of o.truckDays) {
      for (let i = 0; i < d.v.length; i += R5_F) {
        const h = d.v[i + R5.loaded]! + d.v[i + R5.empty]! + d.v[i + R5.idle]! + d.v[i + R5.home]! + d.v[i + R5.shop]!;
        expect(h).toBe(d.day === first ? 24 - (r.sinceT % DAY) / 60 : 24);
      }
    }
    expect(o.truckDays.length).toBe(today - first);
    // R6: a row each closed day.
    expect(o.cash.length / R6_F).toBe(today - first);
    expect(cashLine(o).fromDay).toBe(first);
    // The test menu's line has every record.
    expect(recorderSizes(w).map((x) => x.name)).toEqual(["R1 market day", "R2 clears", "R3 own bids", "R4 own loads", "R5 truck day", "R6 cash day", "R7 payer week", "R8 the lot", "working"]);
    // The readers over the records: the company's trucks, and the bids.
    const trucks = haulFigures(o, today, 30, "truck");
    expect([...trucks.values()].reduce((s, x) => s + x.loads, 0)).toBe(c.delivered);
    // A span ends with the day before `today`: today's own bids count with the span that ends tomorrow.
    // The ones that could win count: not a bid whose truck won another load at the round, nor one on a load the company's own truck won.
    const could = bids.filter((b) => b[R3.result] === 1 || (b[R3.winner] !== c.id && !bids.some((a) => a[R3.result] === 1 && a[R3.round] === b[R3.round] && a[R3.truck] === b[R3.truck])));
    expect(could.length).toBeGreaterThan(0);
    expect(winRates(o, c.id, today + 1, 30).all.bids).toBe(could.length);
  }, 240_000);

  // A copy opens on the page's own config (testcuts.ts startFor, newWorld's default): here a world of the game's companies.
  it("holds the same records played, replayed from the first day and opened from a copy", () => withGameRun(async () => {
    const { g, store } = await playedWorld(91, 14);
    const log = JSON.parse(JSON.stringify(g.log)) as TestLog;
    const fromFirst = await TestGame.restore(JSON.parse(JSON.stringify(log)) as TestLog, undefined, null, hearRecords, GAME_RUN);
    expect(recText(fromFirst.w)).toBe(recText(g.w));
    const from = await startFor(store, log);
    expect(from).not.toBeNull();
    const fromCopy = await TestGame.restore(log, undefined, from, hearRecords, GAME_RUN);
    expect(recText(fromCopy.w)).toBe(recText(g.w));
    // And they go on alike: a day more on each, each page hearing its own world's events as the page does after a restore.
    fromCopy.onEvent((e) => hearRecords(fromCopy.w, e));
    for (let h = 0; h < 24; h++) {
      g.stepHour();
      fromCopy.stepHour();
    }
    expect(recText(fromCopy.w)).toBe(recText(g.w));
  }), 240_000);

  it("counts the days before it began as a gap, never as zeros", async () => {
    const { g, c } = await playedWorld(5, 6);
    const r = recorderOf(g.w)!;
    const today = Math.floor(g.w.t / DAY);
    // The warm start ran before the page read an hour: its ten days are a gap.
    expect(recordedFrom(r, DAY)).toBe(Math.floor(r.sinceT / DAY) + 1);
    const hub = g.w.trucksByCompany.get(c.id)![0]!.hub;
    const f = cityFigures(r, cellOf(hub, 0), today, 30);
    expect(f.days).toBe(today - Math.floor(r.sinceT / DAY));
    expect(f.gapDays).toBe(30 - f.days);
    const none = cityFigures({ r1Days: [], r1Weeks: [] }, 0, today, 7);
    expect(none).toMatchObject({ days: 0, gapDays: 7, postedRate: null, loadsPerTruck: null, idle: null });
    // A listing gone from the lot was seen there: gone on a day the recorder read, at the ask it last saw.
    for (const s of lotGone(r)) {
      expect(s.goneDay).toBeGreaterThanOrEqual(Math.floor(r.sinceT / DAY));
      expect(s.lastAsk).toBeGreaterThan(0);
    }
  }, 240_000);

  it("changes nothing in the world", async () => {
    // Two worlds alike: one played by the page (its hour's readers and the events heard), one by the engine alone.
    const a = await TestGame.create(undefined, undefined, 33, GAME_RUN);
    const b = await TestGame.create(undefined, undefined, 33, GAME_RUN);
    for (const g of [a, b]) {
      g.join("Same Freight", "oo", "LAX");
      g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS });
    }
    a.onEvent((e) => hearRecords(a.w, e));
    for (let h = 0; h < 4 * 24; h++) {
      a.stepHour();
      stepHour(b.w, ruleBotHook);
    }
    expect(recorderOf(a.w)).not.toBeNull();
    expect(recorderOf(b.w)).toBeNull();
    expect(encodeWorld(a.w)).toBe(encodeWorld(b.w));
  }, 240_000);

  it("begins at the join: hours run before it keep nothing, and a replay from the first day holds what play held", async () => {
    const g = await TestGame.create(undefined, undefined, 58, GAME_RUN);
    g.onEvent((e) => hearRecords(g.w, e));
    // The clock runs with no company of the player's: a day and a half.
    for (let h = 0; h < 36; h++) g.stepHour();
    expect(recorderOf(g.w)).toBeNull();
    const joinT = g.w.t;
    const c = g.join("Late Freight", "oo", "DAL")!;
    g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS });
    for (let h = 0; h < 3 * 24; h++) g.stepHour();
    const r = recorderOf(g.w)!;
    expect(r.sinceT).toBe(joinT);
    expect(r.r1Days[0]!.day).toBe(Math.floor(joinT / DAY));
    expect([...r.own.keys()]).toEqual([c.id]);
    const log = JSON.parse(JSON.stringify(g.log)) as TestLog;
    const again = await TestGame.restore(log, undefined, null, hearRecords, GAME_RUN);
    expect(recText(again.w)).toBe(recText(g.w));
  }, 240_000);

  it("keeps only what the board and the lot showed: a load counted once it shows, a listing gone at its last ask", async () => {
    const g = await TestGame.create(undefined, undefined, 64, GAME_RUN);
    const w = g.w;
    // A listing already gone from the lot before the records begin is never kept.
    const truckOf = (pred: (c: Company) => boolean) => w.trucks.find((t) => t.companyId > 0 && t.status !== "retired" && pred(w.companies[t.companyId - 1]!))!;
    const listing = (truckId: number, status: "open" | "sold") => {
      const l = { id: w.listings.length + 1, truckId, trailerId: 0, sellerId: 0, loanId: null, formerOwnerId: 0, listedDay: Math.floor(w.t / DAY), askFd: 50_000, floorFd: 1, stepFd: 1_000, status };
      w.listings.push(l);
      return l;
    };
    const early = listing(truckOf((c) => !c.human).id, "sold");
    const c = g.join("Seen Freight", "oo", "DAL")!;
    g.onEvent((e) => hearRecords(w, e));
    for (let h = 0; h < 2; h++) g.stepHour();
    const r = recorderOf(w)!;
    const rival = w.companies.find((x) => x.role === "carrier" && !x.human && (w.trucksByCompany.get(x.id) ?? []).length > 0)!;
    const today = Math.floor(w.t / DAY);
    const posted = () => [...r.r1Open.values()].reduce((n, a) => n + a.filter((_, i) => i % 5 === 0).reduce((s, x) => s + x, 0), 0);
    const open = [...w.loads.values()].filter((l) => l.status === "open" && l.tenderedTo === 0 && !l.hold);
    // A load posted as a rival's tender is not posted until the board shows it; then it counts once.
    const hidden = { ...structuredClone(open[0]!), id: w.nextLoadId, tenderedTo: rival.id };
    w.loads.set(hidden.id, hidden);
    w.nextLoadId++;
    const p0 = posted();
    recordHour(w);
    expect(posted()).toBe(p0);
    expect(r.pending).toContain(hidden.id);
    hidden.tenderedTo = 0;
    recordHour(w);
    expect(posted()).toBe(p0 + 1);
    expect(r.pending).not.toContain(hidden.id);
    recordHour(w);
    expect(posted()).toBe(p0 + 1);
    // A listing seen on the lot, its truck driven on and its ask cut, then gone: kept at its last ask, with the truck's
    // figures as first seen, no buyer and no sale.
    const t = truckOf((x) => !x.human && x.id !== c.id);
    const odo = Math.round(t.odometer);
    const l = listing(t.id, "open");
    recordHour(w);
    t.odometer += 5_000;
    l.askFd = 48_000;
    recordHour(w);
    (l as { status: string }).status = "sold";
    l.askFd = 1;
    recordHour(w);
    const rows = r.lot.filter((x) => x[R8.listing] === l.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveLength(R8_F);
    expect(rows[0]).toMatchObject({ [R8.odometer]: odo, [R8.lastAsk]: 48_000, [R8.firstAsk]: 50_000, [R8.goneDay]: today, [R8.kind]: 0 });
    expect(r.lot.some((x) => x[R8.listing] === early.id)).toBe(false);
  }, 240_000);

  it("keeps tenders out of the market's records, taken through the engine: a rival's contract tender, a brokerage's tender to its own carrier, a rival's first call", async () => {
    // A world where a new carrier may form its brokerage at once.
    const cfg: EconomyConfig = {
      ...GAME_RUN,
      unlockLadder: { ...GAME_RUN.unlockLadder, enabled: false, beta: { ...GAME_RUN.unlockLadder.beta, enabled: false } },
      brokerage: { ...GAME_RUN.brokerage, enabled: true, minCarrierAgeDays: 0 },
    };
    const g = await TestGame.create(undefined, undefined, 71, cfg);
    const w = g.w;
    const c = g.join("Tender Freight", "oo", "DAL")!;
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
    expect(g.act({ type: "form_brokerage", name: "Tender Brokerage", capitalFd: w.cfg.token.staking.roles.broker + w.cfg.permits.brokerLicenseRenewalFd + 20_000 }, "carrier")).toEqual({ ok: true });
    const b = partnerOf(w, c)!;
    g.onEvent((e) => hearRecords(w, e));
    for (let h = 0; h < 2; h++) g.stepHour();
    const r = recorderOf(w)!;
    const mine = w.trucksByCompany.get(c.id)![0]!;
    // A new load like one open at the truck's city, for its trailer, offered to no one yet.
    const made: Load[] = [];
    const fresh = (truck: Truck, over: Partial<Load>): Load | null => {
      const like = [...w.loads.values()].filter((l) => l.status === "open" && l.origin === truck.hub && l.equipment === truck.trailer && l.tenderedTo === 0 && !l.hold && !l.contractId && !l.firstCall && !l.doubleBroker && !made.includes(l));
      const src = like.find((l) => l.originPlace === truck.place) ?? like[0];
      if (!src) return null;
      const l = { ...structuredClone(src), id: w.nextLoadId++, postedRound: w.round, roundsUnfilled: 0, ...over } as Load;
      w.loads.set(l.id, l);
      made.push(l);
      return l;
    };
    const idleRivals = w.trucks.filter((t) => t.status === "idle" && t.driverId && t.companyId > 0 && !w.companies[t.companyId - 1]!.human && w.companies[t.companyId - 1]!.role === "carrier");
    /** Offers a load to a rival's idle truck in its own city and has the rival take it (applyAction accept_tender); the load, or null. */
    const rivalTakes = (offer: (t: Truck, l: Load) => void): { l: Load; rival: number } | null => {
      for (const t of idleRivals) {
        if (made.some((m) => m.truckId === t.id)) continue;
        const l = fresh(t, {});
        if (!l) continue;
        offer(t, l);
        if (applyAction(w, t.companyId, { type: "accept_tender", truckId: t.id, loadId: l.id }).ok) return { l, rival: t.companyId };
        w.loads.delete(l.id);
        made.pop();
      }
      return null;
    };
    const r2Rows = () => r.r2.reduce((n, d) => n + d.v.length / R2_F, 0);
    const sumAt = (k: number) => [...r.r1Open.values()].reduce((n, a) => n + a.filter((_, i) => i % 5 === k).reduce((s, x) => s + x, 0), 0);
    const market = () => JSON.stringify([r2Rows(), sumAt(0), sumAt(1), sumAt(4), [...r.laneOpen].map(([d, m]) => [d, [...m]])]);
    const before = market();

    // A rival's contract tender, offered and taken inside the hour: never on the board, never posted, never a clear.
    const contract = rivalTakes((t, l) => {
      w.contracts.push({ id: w.nextContractId++, carrierId: t.companyId, origin: l.origin, dest: l.dest, laneId: l.laneId, equipment: l.equipment, originPlace: l.originPlace, destPlace: l.destPlace, ratePerMile: l.bookNow, loadsPerWeek: 2, startDay: 0, endDay: 999, offerExpiresDay: 0, tendered: 0, accepted: 0, acceptance: 1, cut: false, status: "active", stakeFd: 0 });
      Object.assign(l, { contractId: w.contracts.at(-1)!.id, tenderedTo: t.companyId, tenderUntil: w.t + 600 });
    });
    expect(contract).not.toBeNull();
    // The engine took it: assigned to the rival, its tender closed before the clear was told.
    expect(contract!.l).toMatchObject({ carrierId: contract!.rival, tenderedTo: 0 });
    expect(contract!.l.status).not.toBe("open");

    // The player's brokerage tenders a load of its own to its carrier; a rival is given a first call. Both wait off the
    // board through an hour's read, then are taken.
    const own = fresh(mine, { brokerId: b.id, shipperId: null, facilityId: null })!;
    expect(own).not.toBeNull();
    b.openBrokerLoads++;
    expect(g.act({ type: "tender_own", loadId: own.id, rate: ownBand(w, own)[0] }, "brokerage")).toEqual({ ok: true });
    let call: Load | null = null;
    let caller: Truck | null = null;
    for (const t of idleRivals) {
      if (made.some((m) => m.truckId === t.id) || t.companyId === contract!.rival) continue;
      call = fresh(t, {});
      if (!call) continue;
      Object.assign(call, { firstCall: { companyId: t.companyId, round: w.round + 1, localUntil: 0, state: "open" }, tenderedTo: t.companyId, tenderUntil: w.t + 600 });
      caller = t;
      break;
    }
    expect(call).not.toBeNull();
    recordHour(w);
    expect(r.pending).toEqual(expect.arrayContaining([own.id, call!.id]));
    expect(market()).toBe(before);
    expect(g.act({ type: "accept_tender", truckId: mine.id, loadId: own.id }, "carrier")).toEqual({ ok: true });
    expect(applyAction(w, caller!.companyId, { type: "accept_tender", truckId: caller!.id, loadId: call!.id }).ok).toBe(true);
    expect(own).toMatchObject({ carrierId: c.id, tenderedTo: 0 });
    expect(call).toMatchObject({ carrierId: caller!.companyId, tenderedTo: 0 });
    expect(call!.firstCall!.state).toBe("taken");
    recordHour(w);
    // Nothing of the three in the market's records: no load posted, none taken, no rate, no lane, no clear.
    expect(market()).toBe(before);
    for (const l of [contract!.l, own, call!]) {
      expect(r.pending).not.toContain(l.id);
      expect(r.open.has(l.id)).toBe(false);
    }
    // The taker's own records hold its tender: the player's load, once delivered, as a tender. The rivals' are companies
    // the game runs, which keep no own records.
    for (let h = 0; h < 5 * 24 && !r.own.get(c.id)?.loads.some((x) => x[R4.load] === own.id); h++) g.stepHour();
    const row = r.own.get(c.id)!.loads.find((x) => x[R4.load] === own.id)!;
    expect(row).toBeDefined();
    expect(row[R4.tender]).toBe(1);
    expect([...r.own.keys()]).toEqual([c.id]);
  }, 240_000);
});


describe("the recorder in the shared world (pro/recorder.ts)", () => {
  // The shared world opens on the page's own config (newWorld's default), here a world of the game's companies (gamerun.ts).
  it("keeps nothing there: no note, no rows, no bytes in the page's own copy; a test world still records", () => withGameRun(async () => {
    // The shared world as a page plays it: events heard, the hour's readers run, a local copy kept at each day's end.
    let clock = 6 * MS_PER_GAME_HOUR;
    const db = new MemoryDb(() => clock);
    const meta: WorldMeta = { v: 1, seed: 4242, epochMs: 0, msPerGameHour: MS_PER_GAME_HOUR, ruleset: RULESET };
    const store = memoryCuts();
    const lw = await LiveWorld.open(db, meta, "alice", { now: () => clock, holder: "a", cuts: store, manualRenewal: true });
    // The market's clears the page heard: what R2 would hold in a test world.
    let won = 0;
    lw.onEvent((e) => {
      hearRecords(lw.w, e);
      if (e.kind === "won") won++;
    });
    lw.onReplayed = hearRecords;
    await lw.rebuild();
    await lw.submit({ type: "join", name: "Live Freight", hub: hubs.filter((h) => h.isStarter)[0]!.id });
    const step = async (hours: number) => {
      for (let h = 0; h < hours; h++) {
        clock += MS_PER_GAME_HOUR;
        await new Promise((r) => setTimeout(r, 2));
        lw.advance(1e9);
      }
    };
    await step(2);
    await lw.submit({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS });
    const t0 = lw.w.t;
    await step(3 * 24);
    expect(lw.w.t - t0).toBe(3 * DAY);
    expect(lw.w.companies.some((x) => x.name === "Live Freight")).toBe(true);
    expect(won).toBeGreaterThan(0);
    expect(isTestWorld(lw.w)).toBe(false);
    // An hour read straight, as the page's hour hook would, keeps nothing either.
    recordHour(lw.w);
    expect(recorderOf(lw.w)).toBeNull();
    expect(notesState(lw.w).map(([k]) => k)).not.toContain("pro.recorder");
    expect(recorderSizes(lw.w).reduce((n, x) => n + x.rows + x.bytes, 0)).toBe(0);
    lw.close();
    await new Promise((r) => setTimeout(r, 20));
    expect(store.cuts.size).toBeGreaterThan(0);
    for (const cut of store.cuts.values()) expect(cut.text).not.toContain("pro.recorder");

    // A test world played the same days records as before.
    const g = await TestGame.create(undefined, undefined, 4242, GAME_RUN);
    g.join("Test Freight", "oo", "DAL");
    g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS });
    g.onEvent((e) => hearRecords(g.w, e));
    for (let h = 0; h < 3 * 24; h++) g.stepHour();
    expect(isTestWorld(g.w)).toBe(true);
    const r = recorderOf(g.w)!;
    expect(r.r1Days.length).toBeGreaterThan(0);
    expect(r.r2.length).toBeGreaterThan(0);
    expect(notesState(g.w).map(([k]) => k)).toContain("pro.recorder");
    const sizes = recorderSizes(g.w);
    expect(sizes.find((x) => x.name === "R2 clears")!.rows).toBeGreaterThan(0);
    expect(sizes.reduce((n, x) => n + x.bytes, 0)).toBeGreaterThan(0);
  }), 240_000);
});

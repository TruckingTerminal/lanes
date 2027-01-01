import "./seed.js";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { h } from "preact";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { AHEAD_STATUSES, bookLoad, canMake, checkpointHash, companyAccount, createTruck, crewed, dayOf, emptyMiles, encodeWorld, freeOf, itemPriceUsd, mayTake, newStaff, releaseLoad, roundT, seatDriver, vettingBlock, type Company, type Load, type Truck, type World } from "@lanes/engine";
import { bidFloorOf, boardRows, type BoardRow } from "../src/board.js";
import { deskHaulers, deskResults, deskToday, spreadOf } from "../src/brokerdesk.js";
import { BIDRAIL } from "../src/copy-bid.js";
import { BOARD, IULIIA_SAY } from "../src/copy.js";
import { WINDOWS } from "../src/copy-windows.js";
import { cutExtras } from "../src/cuts.js";
import { GAME_CONFIG, TestGame } from "../src/game.js";
import { usd } from "../src/format.js";
import { MAX_WORDS, type Ctx, type Words } from "../src/school/kit.js";
import { COURSES } from "../src/school/catalog.js";
import { loadIs } from "../src/school/kit.js";
import { S } from "../src/state.js";
import { LoadCard, Loads } from "../src/ui/panels/Board.js";
import { Money, MONEY_NOW } from "../src/ui/panels/Money.js";
import { Book } from "../src/ui/panels/Brokerage.js";
import { assetUsdShut, itemUsdShut } from "../src/usdroom.js";
import { bidMiss, bidMissFor, bidMissLine, nobodyKey, ratePath } from "../src/windowsui.js";
import { BROKERAGE_BOTH, GAME_RUN } from "./gamerun.js";
import { all, draw, press, settle, withMiniDom, type MiniEl } from "./minidom.js";

/**
 * Page round P101b: what the page says of a bid, a rate and a load, held to what the engine does with them: a bid the next
 * round would drop is not offered, a rate is called rising only where it rises, a load its carrier gives up counts once on
 * the brokerage's desk, and a dollar price over what is left to spend is shut.
 */
const text = (root: MiniEl): string => root.textContent.replace(/\s+/g, " ");
const HOUR = 60;
const ANY = { dest: "any", maxDh: Infinity, query: "" } as const;
const openLoads = (w: World): Load[] => [...w.loads.values()].filter((l) => l.status === "open" && !l.hold && l.latestPickupT !== undefined);

describe("a bid and the round that settles it", () => {
  let g: TestGame;
  let w: World;
  let c: Company;
  let t: Truck;
  const saved = S.game;
  beforeAll(async () => {
    g = await TestGame.create(undefined, undefined, 10_108, GAME_CONFIG);
    w = g.w;
    c = g.join("Evening Bid Freight", "oo", "DAL")!;
    t = w.trucksByCompany.get(c.id)![0]!;
    S.game = g as never;
  }, 240_000);
  afterAll(() => {
    S.game = saved;
  });
  const hour = (): number => (w.t / HOUR) % 24;
  const until = (hh: number): void => {
    do g.stepHour();
    while (hour() !== hh);
  };
  /** A board row the truck can take, its pickup where the truck stands, closing at `closeT`. */
  const atTheDoor = (closeT: number): BoardRow => {
    const l = boardRows(w, c, t, ANY).find((r) => !r.block && r.l.contractId === 0 && r.l.hot === 0 && r.l.latestPickupT! > w.t + 24 * HOUR)!.l;
    Object.assign(l, { originPlace: t.place, origin: t.hub, readyT: w.t, latestPickupT: closeT });
    return boardRows(w, c, t, { ...ANY, id: l.id })[0]!;
  };

  it("one placed in the evening for a pickup closing 06:00 to 07:00 never wins, though the truck stands at the pickup; the page says so first", () => {
    const spare = w.cfg.windows.planMarginMinutes!;
    for (const mins of [15, 30, spare - 1]) {
      until(20);
      const round = roundT(w, w.round + 1);
      const r = atTheDoor(round + mins);
      const miss = bidMiss(w, c, t, r.l)!;
      expect(miss).toMatchObject({ why: "pickup", roundT: round, needT: round + mins - spare, closeT: round + mins });
      expect(miss.at).toBeGreaterThanOrEqual(round);
      expect(r.suggest).toBeNull();
      expect(loadIs.biddable({ cfg: w.cfg, w, c, live: false } as never, r, t)).toBe(false);
      // The engine takes the order, and the round drops it: the load is still open after it, and then it is lost.
      expect(g.act({ type: "place_bid", truckId: t.id, loadId: r.l.id, rate: Math.max(bidFloorOf(w, c, r.l), r.l.bookNow) })).toEqual({ ok: true });
      until(6);
      expect(w.loads.get(r.l.id)?.status).toBe("open");
      expect(t.status).toBe("idle");
      until(18);
      expect(w.loads.has(r.l.id)).toBe(false);
    }
  }, 240_000);

  it("the same bid with a pickup that closes later can win, and the page offers it", () => {
    until(20);
    const round = roundT(w, w.round + 1);
    const r = atTheDoor(round + w.cfg.windows.planMarginMinutes! + 5);
    expect(bidMiss(w, c, t, r.l)).toBeNull();
    // The night before the round's own check, for every load on the board, is what the round finds.
    const missOf = bidMissFor(w, c, t);
    const said = openLoads(w).filter((l) => l.equipment === t.trailer).map((l) => ({ id: l.id, miss: missOf(l) !== null }));
    expect(g.act({ type: "place_bid", truckId: t.id, loadId: r.l.id, rate: Math.max(bidFloorOf(w, c, r.l), r.l.bookNow * 0.8) })).toEqual({ ok: true });
    until(5);
    w.manualBids.delete(t.id);
    until(6);
    let yes = 0;
    let no = 0;
    for (const x of said) {
      const l = w.loads.get(x.id);
      if (!l || l.status !== "open" || l.latestPickupT === undefined) continue;
      expect(canMake(w, t, l).ok, `load ${x.id}`).toBe(!x.miss);
      if (x.miss) no++;
      else yes++;
    }
    expect(yes).toBeGreaterThan(20);
    expect(no).toBeGreaterThan(3);
  }, 240_000);

  it("wins where nothing stands in its way", () => {
    until(20);
    const r = atTheDoor(roundT(w, w.round + 1) + w.cfg.windows.planMarginMinutes! + 5);
    expect(bidMiss(w, c, t, r.l)).toBeNull();
    expect(g.act({ type: "place_bid", truckId: t.id, loadId: r.l.id, rate: Math.max(bidFloorOf(w, c, r.l), r.l.bookNow * 0.8) })).toEqual({ ok: true });
    until(6);
    expect(w.loads.get(r.l.id)).toMatchObject({ carrierId: c.id });
  }, 240_000);

  it("the sheet shuts the bid, leaves Book now and gives the times", async () => {
    // The truck has its first load: a second world's truck, idle, for the sheet.
    const g2 = await TestGame.create(undefined, undefined, 10_109, GAME_CONFIG);
    const c2 = g2.join("Evening Sheet Freight", "oo", "DAL")!;
    [g, w, c, t] = [g2, g2.w, c2, g2.w.trucksByCompany.get(c2.id)![0]!];
    S.game = g as never;
    until(20);
    const r = atTheDoor(roundT(w, w.round + 1) + 30);
    const miss = bidMiss(w, c, t, r.l)!;
    const line = bidMissLine(w, r.l, miss, 1, true);
    expect(line).toMatch(/^A bid can't win this load\. Bids clear \w{3} 06:00\. After that, the earliest Truck 1 can be at .+ is \w{3} 06:00, but it has to be there by \w{3} 05:30, 1 h before the pickup closes\. Only Book now can get it\.$/);
    expect(bidMissLine(w, r.l, miss, 1, false)).not.toContain("Book now");
    await withMiniDom(async (root) => {
      S.selTruck = t.id;
      S.openLoad = r.l.id;
      draw(root, h(Loads, {}));
      await settle();
      expect(text(root)).toContain(line);
      const bids = all(root).filter((e) => e.localName === "button" && /^Bid \d/.test(e.textContent));
      expect(bids).toEqual([]);
      S.openLoad = null;
    });
    // A pickup that closes by the round keeps its own line.
    r.l.latestPickupT = miss.roundT;
    expect(bidMissLine(w, r.l, bidMiss(w, c, t, r.l)!, 1, true)).toBe(BIDRAIL.shutsFirst("06:00"));
  }, 240_000);
});

/** `look` at minute `at`, before anything the engine does at it (a round's first act among them): the clock's own step. Undone by the function returned. */
function atMinute(w: World, at: number, look: () => void): () => void {
  let t = w.t;
  Object.defineProperty(w, "t", {
    configurable: true,
    enumerable: true,
    get: () => t,
    set: (v: number) => {
      t = v;
      if (v === at) look();
    },
  });
  return () => void Object.defineProperty(w, "t", { configurable: true, enumerable: true, writable: true, value: t });
}

/** `n` more trucks for a person's carrier, a hired driver in each, standing where its first does. */
function addCrewed(w: World, c: Company, n: number): void {
  const a = w.trucksByCompany.get(c.id)![0]!;
  for (let i = 0; i < n; i++) {
    const b = createTruck(w, c, "owned", "workhorse", a.trailer);
    const s = newStaff(w, "driver", 0.6, 0.6);
    Object.assign(s, { status: "employed", companyId: c.id, pay: 0.6 });
    w.staffByCompany.get(c.id)!.push(s);
    seatDriver(w, s, b);
    Object.assign(b, { place: a.place, targetPlace: a.place, hub: a.hub, targetHub: a.hub });
  }
}
/** Books an idle truck one of the board's near, short loads, a different one a truck. */
function bookNear(g: TestGame, c: Company, t: Truck, i: number): void {
  const row = boardRows(g.w, c, t, { dest: "any", maxDh: 250, query: "" })
    .filter((x) => !x.block && x.l.hot === 0)
    .sort((a, b) => a.l.miles - b.l.miles)[i % 4];
  if (row) g.act({ type: "book_load", truckId: t.id, loadId: row.l.id }, "carrier");
}

describe("what the page says of a bid, and the round's own check at its minute", () => {
  it("agree for an idle truck on every load; for one on a job the page shuts only a bid the round refuses, and says nothing of one still on it", async () => {
    const canBid = (t: Truck): boolean => crewed(t) && t.nextLoadId === undefined && (t.status === "idle" || AHEAD_STATUSES.has(t.status));
    type State = "idle" | "ends before" | "still on it";
    const tally = (): Record<string, number> => ({ agree: 0, "open, refused": 0, "shut, accepted": 0, shut: 0 });
    const count: Record<State, Record<string, number>> = { idle: tally(), "ends before": tally(), "still on it": tally() };
    const rounds: Record<State, number> = { idle: 0, "ends before": 0, "still on it": 0 }; // rounds with such a truck an hour before
    for (let seed = 20_001; seed <= 20_010 && Math.min(...Object.values(rounds)) < 6; seed++) {
      const g = await TestGame.create(undefined, undefined, seed, GAME_CONFIG);
      const w = g.w;
      const c = g.join("Round Check Freight", "fleet", "DAL")!;
      w.ledger.post(w.t, "faucet:test", companyAccount(c.id), 400_000, "test");
      addCrewed(w, c, 6);
      for (let r = 0; r < 50; r++) {
        const at = roundT(w, w.round + 1);
        const had = new Set<State>();
        const said: { state: State; t: Truck; l: Load; miss: boolean }[] = [];
        let undo: (() => void) | null = null;
        while (w.t < at) {
          const lead = (at - w.t) / HOUR;
          // One pickup a round that closes half an hour after it.
          if (lead === 11) {
            const soon = openLoads(w).find((l) => l.equipment === "van" && l.latestPickupT! > at + 24 * HOUR);
            if (soon) soon.latestPickupT = at + 30;
          }
          // An hour before; and eleven, when the evening's bids are placed.
          if (lead === 1 || lead === 11)
            for (const t of w.trucksByCompany.get(c.id)!) {
              if (!canBid(t)) continue;
              const state: State = t.status === "idle" ? "idle" : freeOf(w, t).run.t < at ? "ends before" : "still on it";
              const missOf = bidMissFor(w, c, t);
              if (lead === 1) had.add(state);
              for (const l of openLoads(w)) if (l.equipment === t.trailer && l.latestPickupT! > at) said.push({ state, t, l, miss: missOf(l) !== null });
            }
          if (lead === 1)
            undo = atMinute(w, at, () => {
              for (const x of said) {
                // Left out: a load taken since, and a truck its dispatcher has sent on another (the round reads no bid for it).
                if (x.l.status !== "open" || !w.loads.has(x.l.id) || !canBid(x.t) || (x.state === "idle" && x.t.status !== "idle")) continue;
                const ok = canMake(w, x.t, x.l).ok;
                const n = count[x.state];
                n[ok !== x.miss ? "agree" : ok ? "shut, accepted" : "open, refused"]!++;
                if (x.miss) n.shut!++;
              }
            });
          g.stepHour();
        }
        undo!();
        for (const x of had) rounds[x]++;
        w.trucksByCompany.get(c.id)!.forEach((t, i) => {
          if (i > 0 && t.status === "idle" && crewed(t)) bookNear(g, c, t, i);
        });
      }
    }
    console.log("bids against the round's check", JSON.stringify({ rounds, count }));
    expect(Math.min(...Object.values(rounds))).toBeGreaterThanOrEqual(6);
    expect(count.idle).toMatchObject({ "open, refused": 0, "shut, accepted": 0 });
    expect(Math.min(count.idle.agree! - count.idle.shut!, count.idle.shut!)).toBeGreaterThan(1000);
    expect(count["ends before"]).toMatchObject({ "shut, accepted": 0 });
    expect(count["ends before"].shut).toBeGreaterThan(5);
    expect(count["still on it"]).toMatchObject({ "shut, accepted": 0, shut: 0 });
  }, 600_000);
});

describe("reading the page's answers changes no world", () => {
  /** The world as determinism.ts digests it, with the day's metrics and the draws to come, and its whole copy's own hash. */
  const digest = async (w: World): Promise<string> => {
    const books = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating]);
    const body = JSON.stringify({ t: w.t, next: w.nextLoadId, supply: w.ledger.supply(), books, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, rng: w.rng });
    return `${createHash("sha256").update(body).digest("hex").slice(0, 16)} ${await checkpointHash(encodeWorld(w, cutExtras(w)))}`;
  };
  const play = async (reads: boolean): Promise<{ days: string[]; asked: Record<string, number> }> => {
    const g = await TestGame.create(undefined, undefined, 20_020, GAME_CONFIG);
    const w = g.w;
    const c = g.join("Twice Played Freight", "fleet", "DAL")!;
    if (w.ladder) w.ladder.brokerage = dayOf(w.t, w.cfg);
    w.ledger.post(w.t, "faucet:test", companyAccount(c.id), 500_000, "test");
    addCrewed(w, c, 3);
    const capital = w.cfg.token.staking.roles.broker + w.cfg.permits.brokerLicenseRenewalFd + 60_000;
    expect(g.act({ type: "form_brokerage", name: "Twice Played Logistics", capitalFd: capital }, "carrier")).toEqual({ ok: true });
    const b = g.brokerage!;
    for (const l of openLoads(w).filter((x) => x.brokerId === null && x.shipperId === null && !x.contractId && x.hot === 0 && x.latestPickupT! > w.t + 60 * HOUR).slice(0, 10)) {
      Object.assign(l, { brokerId: b.id, vet: 0, ceiling: l.shipperRate * 0.9, bookNow: l.shipperRate * 0.85 });
      b.openBrokerLoads++;
    }
    const asked = { path: 0, nobody: 0, miss: 0, dollars: 0, posted: 0 };
    const look = (): void => {
      for (const l of openLoads(w)) {
        if (ratePath(w, c, l)) asked.path++;
        if (nobodyKey(w, c, l)) asked.nobody++;
        if (l.brokerId === b.id) asked.posted++;
      }
      nobodyKey(w, c, undefined);
      for (const t of w.trucksByCompany.get(c.id)!) {
        const missOf = bidMissFor(w, c, t);
        for (const l of openLoads(w)) if (missOf(l)) asked.miss++;
      }
      for (const item of Object.keys(w.cfg.token.catalogue.items) as Parameters<typeof itemUsdShut>[2][]) if (itemUsdShut(w, c, item)) asked.dollars++;
      assetUsdShut(w, c, 150_000);
    };
    const days: string[] = [];
    for (let hour = 1; hour <= 24 * 5; hour++) {
      if (reads) look();
      g.stepHour();
      if (reads) look();
      // The same orders in both: trucks sent on loads, and the brokerage's offers posted.
      if (hour % 6 === 1) {
        w.trucksByCompany.get(c.id)!.forEach((t, i) => {
          if (i > 0 && t.status === "idle" && crewed(t)) bookNear(g, c, t, i);
        });
        const held = [...w.loads.values()].find((l) => l.hold?.brokerId === b.id);
        if (held) g.act({ type: "post_tender", loadId: held.id, marginPct: 0.08 }, "brokerage");
      }
      if (hour % 24 === 0) days.push(await digest(w));
    }
    return { days, asked };
  };

  it("two copies of one world played five days, one asked every hour, have the same digest at every day's end", async () => {
    const alone = await play(false);
    const read = await play(true);
    console.log("digests", JSON.stringify({ alone: alone.days, read: read.days, asked: read.asked }));
    expect(new Set(alone.days).size).toBe(5);
    expect(read.days).toEqual(alone.days);
    expect(Math.min(read.asked.path!, read.asked.nobody!, read.asked.miss!, read.asked.dollars!, read.asked.posted!)).toBeGreaterThan(100);
  }, 600_000);
});

describe("where a rate goes as its pickup nears", () => {
  let g: TestGame;
  let w: World;
  let c: Company;
  let b: Company;
  const saved = S.game;
  beforeAll(async () => {
    g = await TestGame.create(undefined, undefined, 10_104, GAME_CONFIG);
    w = g.w;
    c = g.join("Rate Path Freight", "fleet", "DAL")!;
    if (w.ladder) w.ladder.brokerage = dayOf(w.t, w.cfg);
    w.ledger.post(w.t, "faucet:test", companyAccount(c.id), 400_000, "test");
    const capital = w.cfg.token.staking.roles.broker + w.cfg.permits.brokerLicenseRenewalFd + 60_000;
    expect(g.act({ type: "form_brokerage", name: "Rate Path Logistics", capitalFd: capital }, "carrier")).toEqual({ ok: true });
    b = g.brokerage!;
    S.game = g as never;
  }, 240_000);
  afterAll(() => {
    S.game = saved;
  });

  it("is called rising only where the next round raises it, for a shipper's load, a brokerage's and a facility's", () => {
    // Some of the shippers' loads turned into a brokerage's (half at a ceiling its shipper raises with, half far under it)
    // and some into a facility's own freight.
    const turned = new Map<number, "broker" | "facility">();
    const turn = (): void => {
      const fresh = openLoads(w).filter((l) => l.brokerId === null && l.shipperId === null && l.contractId === 0 && !turned.has(l.id) && l.latestPickupT! > w.t + 50 * HOUR);
      fresh.slice(0, 24).forEach((l, i) => {
        if (i % 3 === 0) {
          Object.assign(l, { shipperId: c.id });
          turned.set(l.id, "facility");
        } else {
          Object.assign(l, { brokerId: b.id, ceiling: l.shipperRate * (i % 3 === 1 ? 0.95 : 0.6) });
          l.bookNow = Math.min(l.bookNow, l.ceiling * 0.9);
          turned.set(l.id, "broker");
        }
      });
    };
    const seen: Record<string, number> = {};
    turn();
    for (let round = 0; round < 12; round++) {
      while (roundT(w, w.round + 1) - w.t > HOUR) g.stepHour();
      const before = openLoads(w).map((l) => ({ id: l.id, kind: turned.get(l.id) ?? (l.brokerId === null && l.shipperId === null ? "shipper" : null), book: l.bookNow, path: ratePath(w, null, l), last: l.latestPickupT! <= roundT(w, w.round + 1) }));
      g.stepHour();
      for (const x of before) {
        const l = w.loads.get(x.id);
        if (!l || l.status !== "open" || !x.kind) continue;
        const rose = l.bookNow > x.book + 0.005;
        expect(rose, `${x.kind} ${x.path} ${x.book} ${l.bookNow}`).toBe(x.path === "rising");
        seen[`${x.kind}:${x.path}`] = (seen[`${x.kind}:${x.path}`] ?? 0) + 1;
      }
    }
    expect(Math.min(seen["shipper:rising"]!, seen["shipper:later"]!, seen["broker:rising"]!, seen["facility:holds"]!)).toBeGreaterThan(5);
    expect(seen["facility:rising"]).toBeUndefined();
    expect(seen["facility:later"]).toBeUndefined();
  }, 240_000);

  it("holds on a contract's tender and on a pickup that closes by the round", () => {
    const l = openLoads(w).find((x) => x.brokerId === null && x.shipperId === null && ratePath(w, c, x) === "rising")!;
    const had = { contractId: l.contractId, tenderedTo: l.tenderedTo, latestPickupT: l.latestPickupT };
    Object.assign(l, { contractId: 7, tenderedTo: c.id });
    expect(ratePath(w, c, l)).toBe("holds");
    Object.assign(l, had, { latestPickupT: roundT(w, w.round + 1) });
    expect(ratePath(w, c, l)).toBe("holds");
    Object.assign(l, had);
    expect(ratePath(w, c, l)).toBe("rising");
  });

  it("the card's mark and Julia's lines go by it", async () => {
    const t = w.trucksByCompany.get(c.id)!.find((x) => crewed(x))!;
    const rows = boardRows(w, c, t, ANY).filter((r) => r.l.latestPickupT !== undefined && r.l.latestPickupT > w.t && r.l.latestPickupT - w.t <= 2 * 1440);
    const seen = new Set<string>();
    await withMiniDom((root) => {
      for (const r of rows) {
        const rising = ratePath(w, c, r.l) === "rising";
        draw(root, h(LoadCard, { r, truck: t, name: (i: number) => w.net.hubs[i]!.name }));
        expect(text(root)).toContain("closes ");
        expect(text(root).includes("rate rising"), `load ${r.l.id}`).toBe(rising);
        seen.add(String(rising));
      }
    });
    expect([...seen].sort()).toEqual(["false", "true"]);
    const holds = WINDOWS.iuliiaClosingHolds(BOARD.stripCloses("Tue 14:00"));
    expect(holds).toContain("Its rate isn't going up");
    expect(holds).not.toMatch(/climbs|rising/);
    expect(WINDOWS.iuliiaFirstClosing(BOARD.stripCloses("Tue 14:00", true))).toContain("rate climbs each round");
  });

  it("after a round nobody won, Julia says what this load's rate does now", () => {
    const say = (l: Load | undefined): string => {
      const lines = IULIIA_SAY[nobodyKey(w, c, l)]!;
      expect(lines.length).toBeGreaterThan(0);
      return lines.join(" ");
    };
    const shipper = (path: string): Load => openLoads(w).find((l) => l.brokerId === null && l.shipperId === null && ratePath(w, c, l) === path)!;
    expect(say(shipper("rising"))).toContain("goes up next round");
    const days = w.cfg.windows.urgencyRounds / w.cfg.time.boardRoundHours.length;
    expect(say(shipper("later"))).toContain(`until the last ${days} days before the pickup closes`);
    const own = { ...shipper("rising"), id: 9_999_999, shipperId: c.id };
    expect(say(own)).toContain("its rate isn't going up");
    expect(say(undefined)).toContain("off the board now");
    for (const k of Object.keys(IULIIA_SAY)) for (const s of IULIIA_SAY[k]!) expect(s).not.toContain("The shipper will raise the rate before you lower yours");
  });
});

describe("the brokerage's desk", () => {
  const wasOn = BROKERAGE_BOTH.enabled;
  const saved = S.game;
  let g: TestGame;
  let w: World;
  let b: Company;
  beforeAll(async () => {
    BROKERAGE_BOTH.enabled = true;
    g = await TestGame.create(undefined, undefined, 10_107, GAME_RUN);
    w = g.w;
    const c = g.join("Once Each Freight", "fleet", "DAL")!;
    if (w.ladder) w.ladder.brokerage = dayOf(w.t, w.cfg);
    w.ledger.post(w.t, "faucet:test", companyAccount(c.id), 200_000, "test");
    const capital = w.cfg.token.staking.roles.broker + w.cfg.permits.brokerLicenseRenewalFd + 40_000;
    expect(g.act({ type: "form_brokerage", name: "Once Each Logistics", capitalFd: capital }, "carrier")).toEqual({ ok: true });
    b = g.brokerage!;
    b.vetting = 0;
  }, 240_000);
  afterAll(() => {
    BROKERAGE_BOTH.enabled = wasOn;
    S.game = saved;
  });
  /** A carrier that books the load now for a truck that still has a job in hand, so the load waits as its next one. */
  const book = (l: Load, not: number[]): Company => {
    for (const t of w.trucks) {
      const co = w.companies[t.companyId - 1];
      if (!co || co.human || co.id === b.id || not.includes(co.id) || t.trailer !== l.equipment || t.nextLoadId !== undefined || !crewed(t) || t.status === "idle") continue;
      if (vettingBlock(w, co, l) !== null || !mayTake(w, co, l) || !canMake(w, t, l).ok) continue;
      if (bookLoad(w, co, t, l, emptyMiles(w, co, t.place, l.originPlace), true) === null) return co;
    }
    throw new Error("no carrier took it");
  };
  /** A load the brokerage holds, its pickup days away, posted open. */
  const posted = (): Load => {
    const l = openLoads(w).find((x) => x.shipperId === null && x.brokerId === null && !x.contractId && x.hot === 0 && x.latestPickupT! > w.t + 72 * HOUR)!;
    Object.assign(l, { brokerId: b.id, vet: 0, ceiling: l.shipperRate * 0.9, bookNow: l.shipperRate * 0.85 });
    b.openBrokerLoads++;
    return l;
  };
  const standing = (id: number) => deskResults(w, b).filter((r) => r.loadId === id && r.kind === "covered" && !r.undone);

  it("counts a load its carrier releases and another covers once, at the second carrier's spread", () => {
    const day = (): ReturnType<typeof deskToday> => deskToday(w, b, 30);
    const l = posted();
    g.stepHour();
    const was = day();
    const first = book(l, []);
    g.stepHour();
    expect(standing(l.id).map((r) => r.carrierId)).toEqual([first.id]);
    expect(releaseLoad(w, first, l)).toBeNull();
    g.stepHour();
    expect(standing(l.id)).toEqual([]);
    expect(day()).toMatchObject({ covered: was.covered, fd: was.fd });
    expect(deskHaulers(w, b).some((x) => x.id === first.id && x.n > 0 && !deskResults(w, b).some((r) => r.carrierId === first.id && !r.undone))).toBe(false);
    l.bookNow = l.shipperRate * 0.8;
    const second = book(l, [first.id]);
    g.stepHour();
    expect(standing(l.id).map((r) => r.carrierId)).toEqual([second.id]);
    expect(day().covered).toBe(was.covered + 1);
    expect(day().fd).toBeCloseTo(was.fd + spreadOf(w, l).fd, 6);
  }, 240_000);

  it("counts it once too when the release and the next booking fall inside one hour", () => {
    const l = posted();
    g.stepHour();
    const first = book(l, []);
    g.stepHour();
    expect(releaseLoad(w, first, l)).toBeNull();
    const second = book(l, [first.id]);
    g.stepHour();
    expect(standing(l.id).map((r) => r.carrierId)).toEqual([second.id]);
    // Each result draws as its own chip.
    expect(new Set(deskResults(w, b).map((r) => `${r.kind}${r.loadId}-${r.t}`)).size).toBe(deskResults(w, b).length);
  }, 240_000);

  it("the tender sheet gives your margin once, with its unit after it", async () => {
    const l = posted();
    const mine = w.trucksByCompany.get(g.carrier!.id)!.find((t) => t.status === "idle" && crewed(t))!;
    Object.assign(l, { equipment: mine.trailer, originPlace: mine.place, origin: mine.hub, shipperRate: 4, ceiling: 3.6, bookNow: 3.4 });
    S.game = g as never;
    g.inView = "brokerage";
    await withMiniDom(async (root) => {
      draw(root, h(Book, {}));
      await settle();
      const go = all(root).find((e) => e.localName === "button" && e.textContent.includes("Once Each Freight"));
      expect(go, text(root)).toBeDefined();
      press(go!);
      await settle();
      const line = all(root).find((e) => e.localName === "p" && e.textContent.startsWith("Your margin"))!;
      expect(line.textContent).toMatch(/^Your margin · −?[\d,]+ FD$/);
    });
  }, 240_000);
});

describe("dollar prices before launch", () => {
  let g: TestGame;
  let c: Company;
  const saved = S.game;
  beforeAll(async () => {
    g = await TestGame.create(undefined, undefined, 10_106, GAME_CONFIG);
    c = g.join("Dollar Room Freight", "oo", "DAL")!;
    S.game = g as never;
  }, 240_000);
  afterAll(() => {
    S.game = saved;
  });

  it("a price is shut exactly where the engine refuses it for the season's limit, and says what is left", () => {
    const w = g.w;
    const cap = w.cfg.token.catalogue.usdWindow.capUsdPerMc;
    const price = itemPriceUsd(w, "yardSmall");
    c.usd.wallet = 10_000;
    expect(price).toBeGreaterThan(cap);
    expect(itemUsdShut(w, c, "yardSmall")).toBe(`It costs ${usd(price)}, and you have ${usd(cap)} left to spend in dollars before launch.`);
    expect(g.act({ type: "buy_item", item: "yardSmall", pay: "usd" }).ok).toBe(false);
    c.usdSpentBeta = cap - 120;
    expect(itemUsdShut(w, c, "yardSmall")).toContain("$120 left");
    c.usdSpentBeta = 0;
    // No limit on trucks, trailers, places and businesses today; with one, the same rule.
    expect(w.cfg.token.catalogue.usdWindow.assets.capUsdPerMc).toBeNull();
    expect(assetUsdShut(w, c, 5e6)).toBeNull();
    const had = w.cfg;
    w.cfg = applyLevers(had, { "token.catalogue.usdWindow.assets.capUsdPerMc": 2000, "token.catalogue.usdWindow.capUsdPerMc": price + 1 });
    c.usdSpentBetaAssets = 1500;
    expect(assetUsdShut(w, c, 100_000)).toContain("$500 left");
    expect(assetUsdShut(w, c, 10_000)).toBeNull();
    expect(itemUsdShut(w, c, "yardSmall")).toBeNull();
    c.usdSpentBetaAssets = 0;
    w.cfg = had;
  });

  it("Money's small yard button is shut with the reason beside it", async () => {
    await withMiniDom(async (root) => {
      draw(root, h(Money, {}));
      await settle();
      const btn = all(root).find((e) => e.localName === "button" && e.textContent.includes("Small yard"))!;
      expect(btn).toBeDefined();
      expect(btn.attrs.has("disabled") || btn.attrs.get("aria-disabled") === "true").toBe(true);
      expect(text(root)).toContain(`${itemUsdShut(g.w, c, "yardSmall")} ${MONEY_NOW.yardWithFd}`);
    });
  });

  it("every other dollar button asks the same", () => {
    const src = (f: string): string => readFileSync(new URL(`../src/ui/panels/${f}`, import.meta.url), "utf8");
    for (const f of ["Showroom.tsx", "Dealer.tsx", "Business.tsx", "Money.tsx"]) {
      for (const line of src(f).split("\n").filter((x) => x.includes('pay: "usd"'))) expect(line, f).toMatch(/usdOver|assetUsdShut|yardShut/);
    }
  });
});

describe("the School on vetting", () => {
  const say = (cfg: EconomyConfig, x: Words | undefined): string => (typeof x === "function" ? x({ cfg, w: null, c: null, live: false } as unknown as Ctx) : (x ?? ""));
  const lines = (cfg: EconomyConfig, id: string): string[] =>
    COURSES.flatMap((k) => k.lessons)
      .filter((l) => l.id.endsWith(id))
      .flatMap((l) => l.steps.flatMap((s) => (s.kind === "check" ? [] : [say(cfg, s.say)])));
  const OFF = applyLevers(GAME_CONFIG, { "brokerage.tenderReach.enabled": false });

  it.each(["brokers-and-vetting", "your-brokerage"])("%s says what the desk says: tighter is safer, slower to fill, and can bring fewer offers", (id) => {
    const on = lines(GAME_CONFIG, id).filter((s) => s.includes("Tighter is safer, but loads take longer to fill"));
    expect(on).toHaveLength(1);
    expect(on[0]).toMatch(/fewer/);
    expect(on[0]!.split(/\s+/).length).toBeLessThanOrEqual(MAX_WORDS);
    // Without the shippers' rule on trucks near the pickup, there is nothing to say about offers.
    const off = lines(OFF, id).join(" ");
    expect(off).toContain("is safer, but loads take longer to fill");
    expect(off).not.toMatch(/offer (it|you)? ?fewer|fewer offers/);
  });
});

describe("the Dealer on a phone", () => {
  it("keeps its text off the frame, gives the buy button its own row and wraps the loan's title, on a phone alone", () => {
    const css = readFileSync(new URL("../src/page.html", import.meta.url), "utf8");
    const at = css.indexOf(".buyrow:has(> .payseg) > .btn.primary { flex-basis: 100%; }");
    expect(at).toBeGreaterThan(0);
    const block = css.slice(css.lastIndexOf("@media", at), css.indexOf("\n}", at));
    expect(block).toMatch(/^@media \(max-width: 899px\)/);
    expect(block).toContain(".sheet.ontab-market .panelbox > .stack { padding-left: 8px; padding-right: 8px; }");
    expect(block).toContain("details.loanterms > summary { white-space: normal; }");
  });
});

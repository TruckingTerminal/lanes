import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, LEVERS_BEFORE_2026_12_30, LIVE_LEVERS, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { botState, populate, restoreBotState, ruleBotHook, type BotState } from "@lanes/agents";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import {
  applyAction, cityHauled, comesFreeAt, companyAccount, createWorld, crewed, dayOf, decodeWorld, encodeWorld, fallOffFdNow, fallOffShareOf, formCompany, freeOf, giveUp, mayTender, noShow, npcKey, partnerOf, placeMiles,
  raiseCeiling, reserveFactor, stepHour, tally, tenderedRate, trucksInReach, vettingBlock, type Company, type Load, type Truck, type World,
} from "../src/index.js";
import { EVERY_CITY_OPEN, MAP_OPENS } from "./freight-ways.js";
import { gameRunWorld } from "./game-run-world.js";

/**
 * What a person's brokerage is tendered and what a load it loses costs (tenderCover.ts: brokerage.tenderReach,
 * brokerage.fallOffByCity), who passes standard vetting (fraud.vetting.standard.orCleanLoads), and what a shipper pays for a
 * tender (brokerage.tenderAtSpotLevel). Each switch alone on set-up loads, and each in worlds played hour by hour.
 */
const LIVE = gameRunWorld();
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const [DAL, HOU, SEA] = [hubIdx("DAL"), hubIdx("HOU"), hubIdx("SEA")];
const QUIET = { "breakdowns.per1000MiNew": 0, "token.payment.factoring.contract.enabled": false };

function world(levers: Record<string, unknown> = {}): World {
  const w = createWorld({ cfg: applyLevers(LIVE, { ...QUIET, ...levers }), net, feeds: neutralFeeds, seed: 6 });
  w.loads.clear();
  return w;
}

function company(w: World, role: "carrier" | "broker", human: boolean, hub = "DAL"): Company {
  const c = formCompany(w, { name: `${role} ${w.companies.length}`, role, homeHubId: hub, strategy: "test", orders: [], freePath: role === "carrier", human });
  c.orders = role === "broker" ? [{ kind: "broker", marginPct: 0.1, maxOpenLoads: 6 }] : [];
  c.vetting = 0;
  c.authority.since -= 400;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  return c;
}

/** A van load of `broker`'s out of Dallas (or `origin`), the shipper's rate 3 a mile and the board's Book now 2.4. */
function load(w: World, broker: Company, over: Partial<Load> = {}, origin = DAL): Load {
  const lane = net.lanes.find((x) => x.origin === origin && (origin !== DAL || x.dest === HOU))!;
  const l: Load = {
    id: w.nextLoadId++, laneId: lane.id, origin, dest: lane.dest, miles: lane.miles, equipment: "van",
    brokerId: broker.id, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 3, spotShipperRate: 3, refRate: 2.5, ceiling: 2.7, bookNow: 2.4,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: PLACE_OF_HUB[origin]!, destPlace: PLACE_OF_HUB[lane.dest]!, appointmentT: 1e12, slotT: 0, routeHours: lane.miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...over,
  };
  w.loads.set(l.id, l);
  if (l.brokerId === broker.id) broker.openBrokerLoads++;
  return l;
}

const vanOf = (w: World, c: Company): Truck => (w.trucksByCompany.get(c.id) ?? [])[0]!;
const SHARE = LIVE.brokerRisk.fallOffShare;

// --- Worlds played hour by hour -----------------------------------------------------------------

const NO_LADDER = { "unlockLadder.enabled": false, "unlockLadder.beta.enabled": false };
const REACH = { "brokerage.tenderReach.enabled": true };
const BY_CITY = { "brokerage.fallOffByCity.enabled": true };
const CLEAN = { "fraud.vetting.standard.orCleanLoads": 3 };
const SPOT_LEVEL = { "brokerage.tenderAtSpotLevel": true };
const D = 1440;
/** The three switches the live levers have on since 2026-12-30, off: each test turns on its own. */
const OFF = LEVERS_BEFORE_2026_12_30;

/** A world of `n` stand-ins on the live levers with those three off, `warm` days in, with a person's brokerage formed then. */
function played(levers: Record<string, unknown>, k: { n?: number; warm?: number; vet?: 0 | 1 | 2; seed?: number } = {}): { w: World; b: Company; c: Company } {
  const cfg = applyLevers(withLiveLevers(), { ...NO_LADDER, ...EVERY_CITY_OPEN, ...OFF, ...levers });
  const w = createWorld({ cfg, net: buildNetwork(hubs, cfg), feeds: neutralFeeds, seed: k.seed ?? 4 });
  populate(w, { freeOwnerOperators: k.n ?? 30, fleets: 0, brokers: 0, standIns: true } as never);
  hours(w, (k.warm ?? 0) * 24);
  const c = formCompany(w, { name: "Owner", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 200_000, "test");
  expect(applyAction(w, c.id, { type: "form_brokerage", name: "Brokerage", capitalFd: 110_000 })).toEqual({ ok: true });
  const b = partnerOf(w, c)!;
  if (k.vet !== undefined) expect(applyAction(w, b.id, { type: "set_vetting", tier: k.vet })).toEqual({ ok: true });
  return { w, b, c };
}
function hours(w: World, n: number, each?: () => void): void {
  for (let h = 0; h < n; h++) {
    stepHour(w, ruleBotHook);
    each?.();
  }
}
const text = (w: World): string => encodeWorld(w, botState(w));

describe("the switches", () => {
  const read = (cfg: EconomyConfig) => {
    const k = cfg.brokerage;
    return [k.tenderReach!.enabled, k.fallOffByCity!.enabled, k.tenderAtSpotLevel, cfg.fraud.vetting.standard.orCleanLoads];
  };

  it("are off in the base config; the live levers have the first two on, standard vetting's clean loads at 3 and the price switch off", () => {
    expect(read(economyConfig)).toEqual([false, false, false, 0]);
    expect(read(withLiveLevers())).toEqual([true, true, false, 3]);
    expect(read(applyLevers(withLiveLevers(), OFF))).toEqual([false, false, false, 0]);
    expect(read(LIVE)).toEqual([false, false, false, 0]); // a world of the game's companies, as it ran before
    // The levers name each rule's figures beside its switch, at the config's.
    const live = withLiveLevers().brokerage;
    expect(live.tenderReach).toEqual({ ...economyConfig.brokerage.tenderReach, enabled: true });
    expect(live.fallOffByCity).toEqual({ ...economyConfig.brokerage.fallOffByCity, enabled: true });
    for (const [rule, k] of [["tenderReach", live.tenderReach], ["fallOffByCity", live.fallOffByCity]] as const)
      expect(Object.keys(LIVE_LEVERS).filter((p) => p.startsWith(`brokerage.${rule}.`)).sort()).toEqual(Object.keys(k!).map((x) => `brokerage.${rule}.${x}`).sort());
    expect("brokerage.tenderAtSpotLevel" in LIVE_LEVERS).toBe(false);
  });

  it("the live levers as they stand, played for two weeks: tenders reach a standard brokerage only where a truck may take them, new carriers haul its loads, and a lost one costs 1% to 7% of the pay it was tendered at", () => {
    const { w, b } = played(Object.fromEntries(Object.keys(OFF).map((p) => [p, LIVE_LEVERS[p]])), { n: 100, warm: 12, vet: 1 });
    const seen = { tenders: 0, none: 0, young: 0, unclean: 0, lost: [] as number[] };
    const pay = new Map<number, number>();
    const set = w.loads.set.bind(w.loads);
    w.loads.set = (id, l) => {
      if (l.brokerId === b.id && !w.loads.has(id)) {
        seen.tenders++;
        if (trucksInReach(w, 1, l) === 0) seen.none++;
      }
      return set(id, l);
    };
    const post = w.ledger.post.bind(w.ledger);
    w.ledger.post = (t, from, to, fd, ref, mode) => {
      if (to === "sink:broker_falloff" && from === companyAccount(b.id)) seen.lost.push(fd / pay.get(Number(ref.slice(5)))!);
      return post(t, from, to, fd, ref, mode);
    };
    w.listener = (e) => {
      if (e.kind !== "won" || w.loads.get(e.loadId)!.brokerId !== b.id) return;
      const c = w.companies[e.companyId - 1]!;
      if (dayOf(w.t, w.cfg) - c.authority.since >= 30) return;
      seen.young++;
      if (c.delivered < 3 || (c.failed ?? 0) > 0) seen.unclean++;
    };
    hours(w, 14 * 24, () => {
      for (const l of w.loads.values()) if (l.brokerId === b.id) pay.set(l.id, tenderedRate(l) * l.miles); // before any raise of brokerage.tenderWalk
    });
    expect(seen.tenders).toBeGreaterThan(5);
    expect(seen.young).toBeGreaterThan(2);
    expect([seen.none, seen.unclean]).toEqual([0, 0]);
    expect(seen.lost.length).toBeGreaterThan(0);
    for (const x of seen.lost) {
      expect(x).toBeGreaterThanOrEqual(0.01 - 1e-9);
      expect(x).toBeLessThanOrEqual(SHARE + 1e-9);
    }
    expect(Math.min(...seen.lost)).toBeLessThan(SHARE - 0.005);
  });

  it("off, a brokerage may be tendered any load, every lost load costs the whole charge, and no city's hauled loads are counted", () => {
    const w = world();
    const b = company(w, "broker", true);
    expect(mayTender(w, b, load(w, b, { brokerId: null }))).toBe(true);
    for (let i = 0; i < 9; i++) tally(w, npcKey(DAL), "lost");
    const l = load(w, b);
    expect(fallOffShareOf(w, l)).toBe(SHARE);
    expect(fallOffFdNow(w, l)).toBe(SHARE * l.shipperRate * l.miles);
    const p = played({}, { vet: 0 }).w;
    hours(p, 8 * 24);
    expect(Object.values(p.winTally ?? {}).flat().some((e) => "hauled" in e)).toBe(false);
  });
});

describe("brokerage.tenderReach", () => {
  const ask = (w: World, b: Company, origin = DAL, over: Partial<Load> = {}) => {
    w.t += 1; // the trucks are read once a game minute
    const l = load(w, b, { brokerId: null, ...over }, origin);
    w.loads.delete(l.id);
    return mayTender(w, b, l);
  };

  it("on, only a load with a truck of its trailer near its pickup is tendered, and only while each such truck has fewer than its loads open", () => {
    const w = world(REACH);
    const b = company(w, "broker", true);
    expect(ask(w, b)).toBe(false); // no truck anywhere
    company(w, "carrier", true); // its van stands in Dallas
    expect(ask(w, b)).toBe(true);
    expect(ask(w, b, SEA)).toBe(false);
    expect(ask(w, b, DAL, { equipment: "reefer" })).toBe(false);
    // Open loads far off, for another trailer, or of a broker no person owns take none of its room.
    load(w, b, {}, SEA);
    load(w, b, { equipment: "reefer" });
    load(w, company(w, "broker", false));
    expect(ask(w, b)).toBe(true);
    load(w, b); // one open near for the one truck
    expect(ask(w, b)).toBe(false);
    company(w, "carrier", true);
    expect(ask(w, b)).toBe(true);
    const off = world();
    expect(ask(off, company(off, "broker", true))).toBe(true);
  });

  it("counts only trucks with a driver, of a company that may haul and that the brokerage's vetting lets take the load", () => {
    const w = world(REACH);
    const b = company(w, "broker", true);
    const c = company(w, "carrier", true);
    c.authority.since = 0; // a new authority
    expect(ask(w, b)).toBe(true);
    b.vetting = 1;
    expect(ask(w, b)).toBe(false);
    b.vetting = 0;
    expect(ask(w, b, DAL, { hot: 1.4 })).toBe(false); // a hot load asks standard vetting at the least
    c.authority.status = "suspended";
    expect(ask(w, b)).toBe(false);
    c.authority.status = "active";
    const t = vanOf(w, c);
    const driver = t.driverId;
    t.driverId = 0;
    expect(ask(w, b)).toBe(false);
    t.driverId = driver;
    expect(ask(w, b)).toBe(true);
  });

  it("a truck counts where it comes free: at the receiver of the load it is on, one it is still driving to pick up too, or of the load booked ahead for it", () => {
    const w = world(REACH);
    const b = company(w, "broker", true);
    const c = company(w, "carrier", true);
    const t = vanOf(w, c);
    const own = (over: Partial<Load>, origin = DAL) => load(w, c, { brokerId: null, status: "assigned", carrierId: c.id, truckId: t.id, ...over }, origin);
    const near = (at: number) => {
      w.t += 1;
      return trucksInReach(w, 0, { ...load(w, b, {}, at), id: 0 });
    };
    const out = own({ destPlace: PLACE_OF_HUB[SEA]!, dest: SEA });
    t.loadId = out.id;
    t.status = "toPickup"; // on its way to a pickup in Dallas, for Seattle
    t.targetPlace = PLACE_OF_HUB[DAL]!;
    expect([near(DAL), near(SEA)]).toEqual([0, 1]);
    out.status = "inTransit";
    t.status = "loaded";
    t.targetPlace = PLACE_OF_HUB[SEA]!;
    expect([near(DAL), near(SEA)]).toEqual([0, 1]);
    const next = own({ destPlace: PLACE_OF_HUB[HOU]!, dest: HOU }, SEA);
    t.nextLoadId = next.id;
    expect([comesFreeAt(w, t), near(SEA)]).toEqual([PLACE_OF_HUB[HOU], 0]);
    delete t.nextLoadId;
    t.loadId = null;
    t.status = "repositioning"; // empty, for Dallas
    t.place = PLACE_OF_HUB[SEA]!;
    t.targetPlace = PLACE_OF_HUB[DAL]!;
    expect([near(DAL), near(SEA)]).toEqual([1, 0]);
  });

  it("holds no broker a person doesn't own", () => {
    const w = world(REACH);
    expect(ask(w, company(w, "broker", false))).toBe(true);
  });

  it("played for two weeks, a brokerage gets no tender that no truck can reach, nor more open near one pickup than trucks; off, it does", () => {
    for (const vet of [0, 1] as const) {
      const [on, off] = [REACH, {}].map((levers) => {
        const { w, b } = played({ ...levers, ...CLEAN }, { n: 100, warm: vet === 1 ? 12 : 2, vet });
        const miles = w.cfg.brokerage.tenderReach!.miles;
        const seen = { tenders: 0, none: 0, over: 0 };
        // Each load is read as it joins the world, right after its shipper chose a broker for it.
        const set = w.loads.set.bind(w.loads);
        w.loads.set = (id, l) => {
          if (l.brokerId === b.id && !w.loads.has(id)) {
            const trucks = w.trucks.filter((t) => {
              if (t.trailer !== l.equipment || t.companyId === 0 || !crewed(t) || ["parked", "listed", "retired"].includes(t.status)) return false;
              const c = w.companies[t.companyId - 1]!;
              const free = t.nextLoadId !== undefined ? w.loads.get(t.nextLoadId)!.destPlace : freeOf(w, t).place;
              return c.authority.status === "active" && c.liquidatingSince === null && vettingBlock(w, c, l) === null && placeMiles(w, free, l.originPlace) <= miles;
            }).length;
            const open = [...w.loads.values()].filter((x) => x.brokerId === b.id && x.status === "open" && x.equipment === l.equipment && placeMiles(w, x.originPlace, l.originPlace) <= miles).length;
            seen.tenders++;
            if (trucks === 0) seen.none++;
            else if (open >= trucks) seen.over++;
          }
          return set(id, l);
        };
        hours(w, 14 * 24);
        return seen;
      });
      expect(on!.tenders).toBeGreaterThan(5);
      expect([on!.none, on!.over]).toEqual([0, 0]);
      expect(off!.none).toBeGreaterThan(5);
    }
  });
});

describe("brokerage.fallOffByCity", () => {
  const { leanLoads: LEAN, floorShare: FLOOR } = LIVE.brokerage.fallOffByCity!;
  const count = (w: World, kind: "hauled" | "lost" | "taken", n: number, hub = DAL) => {
    for (let i = 0; i < n; i++) tally(w, npcKey(hub), kind);
  };

  it("on, the charge is times the part hauled of the loads hauled or lost in the trailing week, leaned toward the whole by a few loads; posted ones count for nothing", () => {
    const w = world(BY_CITY);
    const b = company(w, "broker", true);
    const l = load(w, b);
    expect(cityHauled(w, DAL)).toBe(1);
    expect(fallOffShareOf(w, l)).toBe(SHARE);
    count(w, "taken", 50);
    expect(cityHauled(w, DAL)).toBe(1);
    count(w, "lost", 3); // three lost and none hauled: no cliff
    expect(cityHauled(w, DAL)).toBeCloseTo(LEAN / (3 + LEAN), 12);
    count(w, "lost", 1);
    expect(cityHauled(w, DAL)).toBeCloseTo(LEAN / (4 + LEAN), 12);
    count(w, "hauled", 6);
    count(w, "lost", 6);
    expect(cityHauled(w, DAL)).toBeCloseTo((6 + LEAN) / (16 + LEAN), 12);
    expect(fallOffShareOf(w, l)).toBeCloseTo((SHARE * (6 + LEAN)) / (16 + LEAN), 12);
    expect(cityHauled(w, HOU)).toBe(1); // another city's own count
    w.t += 6 * D;
    expect(cityHauled(w, DAL)).toBeCloseTo((6 + LEAN) / (16 + LEAN), 12);
    w.t += D;
    expect(cityHauled(w, DAL)).toBe(1); // a week on
  });

  it("the charge is never under the floor's share of the pay, nor over the whole charge", () => {
    const w = world(BY_CITY);
    const l = load(w, company(w, "broker", true));
    count(w, "lost", 500);
    expect(SHARE * cityHauled(w, DAL)).toBeLessThan(FLOOR);
    expect(fallOffShareOf(w, l)).toBe(FLOOR);
    const high = world({ ...BY_CITY, "brokerage.fallOffByCity.floorShare": 1 });
    expect(fallOffShareOf(high, load(high, company(high, "broker", true)))).toBe(SHARE);
  });

  it("a load that falls off costs what fallOffFdNow said, for a person's broker and the game's own alike; a no-show costs the whole charge", () => {
    for (const human of [true, false]) {
      const w = world(BY_CITY);
      const b = company(w, "broker", human);
      count(w, "lost", 12);
      count(w, "hauled", 4);
      const lose = (l: Load, end: (l: Load) => void) => {
        const before = text(w);
        const said = fallOffFdNow(w, l);
        expect(text(w)).toBe(before); // it writes nothing
        const cash = w.ledger.balance(companyAccount(b.id));
        const cost = b.operating.costFd;
        end(l);
        expect(cash - w.ledger.balance(companyAccount(b.id))).toBeCloseTo(said, 1);
        expect(b.operating.costFd - cost).toBeCloseTo(said, 9);
        return said / (l.shipperRate * l.miles);
      };
      expect(lose(load(w, b), (l) => giveUp(w, l))).toBeCloseTo((SHARE * (4 + LEAN)) / (16 + LEAN), 9);
      expect(lose(load(w, b, { status: "assigned" }), (l) => noShow(w, l))).toBeCloseTo(SHARE, 9);
    }
  });

  it("the game's own broker raises a load's pay no further than the city's charge over what the shipper pays", () => {
    const w = world({ ...BY_CITY, "brokerRisk.fallOffLine.enabled": true });
    const b = company(w, "broker", false);
    count(w, "lost", 12);
    const l = load(w, b);
    const line = l.shipperRate * (1 + (SHARE * LEAN) / (12 + LEAN));
    for (let i = 0; i < 40; i++) raiseCeiling(w, l);
    expect(l.ceiling).toBeCloseTo(line, 9);
  });

  it("played for two weeks: the ledger sums to zero each day, the brokerage's books carry the charge it paid, and the hauled loads are those trucks left their city with", () => {
    const { w, b } = played({ ...BY_CITY, ...CLEAN }, { n: 60, warm: 10 });
    const paid: { fd: number; whole: number; hub: number }[] = [];
    let at: { cost: number; fd: number } | null = null;
    const post = w.ledger.post.bind(w.ledger);
    w.ledger.post = (t, from, to, fd, ref, mode) => {
      if (from === companyAccount(b.id) && to === "sink:broker_falloff") {
        at = { cost: b.operating.costFd, fd };
        const l = w.loads.get(Number(ref.split(":")[1]))!;
        paid.push({ fd, whole: SHARE * l.shipperRate * l.miles, hub: l.origin });
      }
      return post(t, from, to, fd, ref, mode);
    };
    w.listener = (e) => {
      if (e.kind !== "notice" || e.companyId !== b.id || !e.text.includes("fall-off charge")) return;
      expect(b.operating.costFd - at!.cost).toBeCloseTo(at!.fd, 9);
      expect(e.text).toContain(`The fall-off charge is ${Math.round(at!.fd).toLocaleString("en-US")} FD.`);
    };
    const left = new Map<number, { day: number; hub: number }>();
    const rolled = new Set([...w.trucks].filter((t) => t.status === "loaded" || t.status === "unloading").map((t) => t.loadId));
    const from = dayOf(w.t, w.cfg);
    for (let d = 0; d < 14; d++) {
      hours(w, 24, () => {
        for (const t of w.trucks) {
          if ((t.status !== "loaded" && t.status !== "unloading") || t.loadId === null || rolled.has(t.loadId)) continue;
          rolled.add(t.loadId);
          const l = w.loads.get(t.loadId)!;
          // The hour's driving came before the clock moved, so a load that left in a day's last hour is that day's.
          if (l.brokerId === null && l.shipperId === null) left.set(l.id, { day: dayOf(w.t - 60, w.cfg), hub: l.origin });
        }
      });
      let sum = 0;
      for (const [, fd] of w.ledger.accounts()) sum += Math.round(fd * 100);
      expect(sum).toBe(0);
    }
    expect(paid.length).toBeGreaterThan(20);
    for (const x of paid) {
      expect(x.fd).toBeLessThanOrEqual(x.whole + 1e-9);
      expect(x.fd).toBeGreaterThanOrEqual((x.whole * FLOOR) / SHARE - 1e-9);
    }
    expect(paid.filter((x) => x.fd < x.whole - 1e-6).length).toBeGreaterThan(10);
    const today = dayOf(w.t, w.cfg);
    const kept = new Map<string, number>();
    for (const [key, list] of Object.entries(w.winTally ?? {})) for (const e of list) if (e.hauled && e.day >= from && e.day > today - 7) kept.set(`${key}:${e.day}`, e.hauled);
    const seen = new Map<string, number>();
    for (const x of left.values()) if (x.day > today - 7) seen.set(`${npcKey(x.hub)}:${x.day}`, (seen.get(`${npcKey(x.hub)}:${x.day}`) ?? 0) + 1);
    expect(kept.size).toBeGreaterThan(10);
    expect([...kept].sort()).toEqual([...seen].sort());
  });

  it("one seed played twice is equal byte for byte each day, and a world saved in mid-week and restored plays on as the one never saved", () => {
    for (const levers of [BY_CITY, { ...BY_CITY, ...REACH, ...CLEAN, ...SPOT_LEVEL }]) {
      const [a, b] = [1, 2].map(() => played(levers, { warm: 8, vet: levers === BY_CITY ? 0 : 1 }).w) as [World, World];
      const days: string[] = [];
      for (let d = 0; d < 10; d++) {
        hours(a, 24);
        hours(b, 24);
        days.push(text(a));
        expect(text(b) === days[d]).toBe(true);
        if (d === 3) {
          expect(Object.values(a.winTally ?? {}).flat().some((e) => (e.hauled ?? 0) > 0)).toBe(true);
          const { w: r, extras } = decodeWorld(days[d]!, { cfg: a.cfg, net: a.net, feeds: a.feeds });
          restoreBotState(r, extras as BotState);
          restored = r;
        } else if (restored) {
          hours(restored, 24);
          expect(text(restored) === days[d]).toBe(true);
        }
      }
      restored = null;
    }
  });
  let restored: World | null = null;
});

describe("fraud.vetting.standard.orCleanLoads", () => {
  const ask = (w: World, c: Company, vet: 0 | 1 | 2) => vettingBlock(w, c, { vet } as Load);
  const clean = (c: Company) => c.delivered >= 3 && (c.failed ?? 0) === 0;

  it("on, a carrier under the days passes standard with three loads delivered and none failed; strict, a claim and the rating are as they were", () => {
    const w = world(CLEAN);
    const c = company(w, "carrier", true);
    c.authority.since = dayOf(w.t, w.cfg);
    c.delivered = 2;
    expect(ask(w, c, 1)).toBe("authority under 30 days old, and fewer than 3 loads delivered");
    c.delivered = 3;
    expect(ask(w, c, 1)).toBeNull();
    expect(ask(w, c, 2)).toBe("authority under 90 days old");
    c.late = 2; // a late delivery is a delivery
    expect(ask(w, c, 1)).toBeNull();
    c.failed = 1;
    expect(ask(w, c, 1)).toBe("authority under 30 days old, and a load it booked and didn't haul on its record");
    c.delivered = 40;
    expect(ask(w, c, 1)).not.toBeNull();
    w.t += 30 * D;
    expect(ask(w, c, 1)).toBeNull(); // the days, with a failure as without
    w.t -= 30 * D;
    c.failed = 0;
    c.claims.push({ day: 0, until: 400, kind: "unpaid" });
    expect(ask(w, c, 1)).toBe("an open cargo claim");
    c.claims = [];
    c.safety.rating = "unsatisfactory";
    expect(ask(w, c, 1)).toBe("an unsatisfactory safety rating");
  });

  it("off, the days alone, whatever it has delivered", () => {
    for (const levers of [{}, { "fraud.vetting.standard.orCleanLoads": 0 }]) {
      const w = world(levers);
      const c = company(w, "carrier", true);
      c.authority.since = dayOf(w.t, w.cfg);
      c.delivered = 40;
      expect(ask(w, c, 1)).toBe("authority under 30 days old");
      w.t += 30 * D;
      expect(ask(w, c, 1)).toBeNull();
    }
  });

  it("played for a new world's first four weeks: a standard brokerage's loads go only to carriers with three delivered and none failed, one that releases a load gets none after it, a hot load on the board asks the same, and off nobody passes", () => {
    const [on, off] = [CLEAN, {}].map((levers) => {
      const { w, b } = played({ ...MAP_OPENS, ...levers }, { n: 60, vet: 1 });
      const got = { brokered: 0, unclean: 0, after: 0, hotPasses: 0, hotUnclean: 0 };
      const hotRead = new Set<number>();
      let released: number | null = null;
      w.listener = (e) => {
        if (e.kind !== "won") return;
        const l = w.loads.get(e.loadId)!;
        if (l.vet !== 1) return;
        const c = w.companies[e.companyId - 1]!;
        if (l.brokerId === b.id) got.brokered++;
        if (!clean(c)) got.unclean++;
        if (c.id === released) got.after++;
      };
      hours(w, 28 * 24, () => {
        for (const l of w.loads.values()) {
          if (l.hot <= 0 || l.status !== "open" || l.vet !== 1 || hotRead.has(l.id)) continue;
          hotRead.add(l.id);
          for (const c of w.companies) {
            if (c.role !== "carrier" || vettingBlock(w, c, l) !== null) continue;
            got.hotPasses++;
            if (!clean(c)) got.hotUnclean++;
          }
        }
        if (released !== null || w.t < 12 * D) return;
        const l = [...w.loads.values()].find((x) => x.status === "assigned" && x.ahead === true && clean(w.companies[x.carrierId! - 1]!));
        if (!l) return;
        const c = w.companies[l.carrierId! - 1]!;
        expect(vettingBlock(w, c, { vet: 1 } as Load) === null).toBe(levers === CLEAN);
        expect(applyAction(w, c.id, { type: "release_load", loadId: l.id })).toEqual({ ok: true });
        expect(vettingBlock(w, c, { vet: 1 } as Load)).not.toBeNull();
        released = c.id;
      });
      expect(released).not.toBeNull();
      expect(hotRead.size).toBeGreaterThan(0);
      return got;
    });
    expect(on!.brokered).toBeGreaterThan(5);
    expect(on!.hotPasses).toBeGreaterThan(5);
    expect([on!.unclean, on!.after, on!.hotUnclean]).toEqual([0, 0, 0]);
    expect(off).toEqual({ brokered: 0, unclean: 0, after: 0, hotPasses: 0, hotUnclean: 0 });
  });
});

describe("brokerage.tenderAtSpotLevel", () => {
  /** A new world's first tenders to a person's brokerage: the day its contracts are signed at the market as it stands. */
  const first = (levers: Record<string, unknown>, dial = 0.9) => {
    const { w, b } = played({ ...MAP_OPENS, "windows.ratioClampTop": LIVE.rates.ratioClamp[1], ...levers }, { n: 0 });
    w.stab.rateMult = dial;
    const factor = reserveFactor(w) * dial;
    while (w.round === 0) stepHour(w, ruleBotHook);
    return { w, factor, tenders: [...w.loads.values()].filter((l) => l.brokerId === b.id) };
  };

  it("on, a new world's first tenders pay what a spot load pays; off, more, by the Reserve's factor and the dial on the haul's pay", () => {
    const on = first(SPOT_LEVEL);
    const off = first({});
    const level = first({}, 1);
    expect(on.factor).toBeLessThan(0.75);
    expect(on.tenders.length).toBeGreaterThan(5);
    expect(off.tenders.map((l) => l.id)).toEqual(on.tenders.map((l) => l.id));
    on.tenders.forEach((l, i) => {
      const o = off.tenders[i]!;
      expect(l.spotShipperRate).toBeCloseTo(o.spotShipperRate, 9);
      expect(l.shipperRate).toBeCloseTo(l.spotShipperRate, 9);
      expect(l.shipperRate).toBeLessThan(o.shipperRate);
      expect(l.ceiling).toBeCloseTo(l.shipperRate * (1 - on.w.cfg.brokerage.defaultMarginPct), 9);
      expect(l.bookNow).toBeLessThanOrEqual(l.ceiling);
      expect(level.tenders[i]!.shipperRate).toBeCloseTo(o.shipperRate, 9); // off, the dial never reaches it
    });
  });

  it("played on from the ninth day, on: a tender's price moves with the dial as a spot load's does; off, it stays", () => {
    const [on, off] = [SPOT_LEVEL, {}].map((levers) => {
      const { w, b } = played({ ...levers, "token.emission.dialOneWay": false }, { n: 60, warm: 9, vet: 0 });
      const seen: { tender: number; spot: number }[] = [];
      // Each of four days' rounds from one saved copy, at two levels of the dial.
      for (let k = 0; k < 4; k++) {
        const saved = text(w);
        const [a, z] = [1, 0.8].map((dial) => {
          const { w: r, extras } = decodeWorld(saved, { cfg: w.cfg, net: w.net, feeds: w.feeds });
          restoreBotState(r, extras as BotState);
          r.stab.rateMult = dial;
          const [known, round] = [r.nextLoadId, r.round];
          while (r.round === round) stepHour(r, ruleBotHook);
          return [...r.loads.values()].filter((l) => l.id >= known && l.brokerId === b.id);
        }) as [Load[], Load[]];
        for (const l of a) {
          const o = z.find((x) => x.id === l.id && x.laneId === l.laneId && x.equipment === l.equipment);
          if (o) seen.push({ tender: o.shipperRate / l.shipperRate, spot: o.spotShipperRate / l.spotShipperRate });
        }
        hours(w, 24);
      }
      expect(seen.length).toBeGreaterThan(2);
      return seen;
    });
    for (const x of off!) {
      expect(x.tender).toBeCloseTo(1, 12);
      expect(x.spot).toBeLessThan(0.95);
    }
    for (const x of on!) {
      expect(x.tender).toBeLessThan(0.95);
      expect(x.tender).toBeGreaterThan(0.8);
    }
  });
});

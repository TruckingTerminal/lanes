import { economyConfig, LIVE_LEVERS, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB, syntheticCassCycle } from "@lanes/data";
import { populate, ruleBotHook, type PopulationOptions } from "@lanes/agents";
import { noteActApplied } from "./actsapplied.js";
import { booksAfterHour, watchBooks } from "./books.js";
import { notePlaces } from "./network.js";
import { placeName } from "./placewords.js";
import {
  addTruck,
  applyAction,
  closedHubRefusal,
  companyAccount,
  createWorld,
  formCompany,
  hubOpen,
  stepHour,
  type Action,
  type ActionResult,
  type Company,
  type GameEvent,
  type StandingOrder,
  type World,
} from "@lanes/engine";

/**
 * The world every player shares: rule-bot companies plus each human as one more
 * company. The engine is deterministic, so every page that replays the same seed
 * and the same actions computes the same world.
 */

/** Seasons off and the token on, launching after the two-year beta (TOKENOMICS.md). */
// The live world runs the locked levers (config/live.ts) on the base config, seasons off, the token on.
export const GAME_CONFIG: EconomyConfig = {
  ...withLiveLevers(economyConfig),
  seasonClose: { ...economyConfig.seasonClose, enabled: false },
  token: { ...withLiveLevers(economyConfig).token, enabled: true },
};

/**
 * Names the rules the live world runs on. Bump it whenever a change would replay
 * history differently (engine, config, bots, population); a page whose ruleset
 * differs from the world's refuses to run it rather than rewrite the past.
 */
export const RULESET = `lanes-live-1/${economyConfig.version}`;

/**
 * The live levers this page runs (config/live.ts), as a stamp a test world's log keeps beside its ruleset: a log played
 * under other levers reads as from older rules (state.ts readTest), as a log under another ruleset does.
 */
export const LEVERS: string = (() => {
  let h = 0x811c9dc5;
  for (const ch of JSON.stringify(LIVE_LEVERS)) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
})();

/**
 * The rings' fallback and tie-break (Jeff, 2026-11-02: the rings are the best freight at the time of year the player
 * starts, hubcard.ts rankStarters; until the readings are in, and between equal readings, these three in this order).
 */
export const FIRST_HUBS: readonly string[] = ["DAL", "LAX", "PHX"];

export const POPULATION = { freeOwnerOperators: 400, fleets: 120, brokers: 60 };

/** The shared world every player is in, or a private test world (one visitor). */
export type WorldKind = "shared" | "test";

/**
 * The companies a world opens with (config population.humansOnly). Off: the rule bots' population (POPULATION). On: none
 * in the shared world; in a test world `standIns` one-truck carriers run by the rule bots, their homes taken in turn from
 * the hubs a company may start at on the world's first day (the starter hubs that are open, freight.openMap); more arrive
 * each month (population.humansOnly.standInsPerMonth, the agents' admitStandIns).
 */
export function openingPopulation(w: World, kind: WorldKind): PopulationOptions {
  const k = w.cfg.population.humansOnly;
  if (k?.enabled !== true) return POPULATION;
  if (kind === "shared") return { freeOwnerOperators: 0, fleets: 0, brokers: 0 };
  const homes = w.net.starterIdx.filter((i) => hubOpen(w, i)).map((i) => w.net.hubs[i]!.id);
  return { freeOwnerOperators: k.standIns, fleets: 0, brokers: 0, homes, standIns: true };
}
/** Play dollars for the token market (this build has no real money). */
export const PLAYER_WALLET_USD = 100;
export const FLEET_START_EXTRA_FD = 20_000;

/** The orders the dispatcher switch turns on and off (Dispatcher.tsx): bidding, its floor and the rest of its rules. */
export const DISPATCHER_ORDERS = new Set<StandingOrder["kind"]>(["bid", "floor", "reposition", "bookNow", "contracts"]);

export const DEFAULT_ORDERS: StandingOrder[] = [
  { kind: "bid", maxDeadheadMi: 150, price: { mode: "breakEvenPlus", pct: 0.25 } },
  { kind: "floor", breakEvenPlusPct: 0.05 },
  { kind: "reposition", afterIdleRounds: 2, to: { openLoadsWithinMi: 400 } },
  { kind: "bookNow", breakEvenPlusPct: 0.2, maxDeadheadMi: 150 },
  { kind: "homeTime", afterDays: 21, restDays: 5 },
  { kind: "contracts", acceptOffers: true, spotAbovePct: null, maxDeadheadMi: 150 },
];

/**
 * The dispatcher's rules a player turns on (Dispatcher's switch and its first defaults, letDispatcherBid): R1's anchor, bid
 * at what the load usually clears near with break-even the floor (standingOrders.ts clearsNear mode), and no margin
 * floor above break-even. It signs no contract offer: that's the player's own accept, or the rule they switch on. Joins keep DEFAULT_ORDERS: joinCompany is replayed, so its orders are the ruleset's.
 */
// Client batch 8b item 63 (the director's M): turning the dispatcher on is the setup, bidding and its floor; the further
// orders (move idle trucks, book between rounds, take contracts) stay off, each offered once by Julia at its moment
// (ui/OrderOffers.tsx). Contracts stay in the list with acceptOffers false, as before.
export const FURTHER_ORDERS = new Set<StandingOrder["kind"]>(["reposition", "bookNow"]);
export const PLAYER_DISPATCHER_ORDERS: StandingOrder[] = DEFAULT_ORDERS.filter((o) => DISPATCHER_ORDERS.has(o.kind) && !FURTHER_ORDERS.has(o.kind)).map((o) =>
  o.kind === "bid" ? { ...o, price: { mode: "clearsNear", pct: 0 } } : o.kind === "floor" ? { ...o, breakEvenPlusPct: 0 } : o.kind === "contracts" ? { ...o, acceptOffers: false } : o,
);

/**
 * Page batch P13, item 12: the state of the place nearest a hub's own coordinates (the town the hub stands in: the Newark
 * hub's is Newark, NJ), for the hub's own town when it takes the hub's name, on the page's copy of the places (newWorld).
 */
export function hubState(places: readonly { lat: number; lon: number; state: string }[], h: { lat: number; lon: number }): string {
  const k = Math.cos((h.lat * Math.PI) / 180);
  let best = places[0]!;
  let d0 = Infinity;
  for (const q of places) {
    const d = (q.lat - h.lat) ** 2 + ((q.lon - h.lon) * k) ** 2;
    if (d < d0) {
      d0 = d;
      best = q;
    }
  }
  return best.state;
}

/**
 * `cfg`: the rules (tests only: client batch W's run a world with windows on before the switch-on commit); `kind`: the
 * shared world or a test world, for the companies it opens with (openingPopulation).
 */
export function newWorld(seed: number, cfg: EconomyConfig = GAME_CONFIG, kind: WorldKind = "shared"): World {
  const built = buildNetwork(hubs, cfg);
  // Client batch 8e item 71: one name for one place. A hub's own town is called by the hub's name ("Newark", not "New
  // York City" for the town the Newark hub sits in), so the truck card, the board and Julia agree.
  // Page batch P13, item 12: and the state of the place at the hub's own coordinates (hubState), so the Newark hub reads
  // "Newark, NJ", not "Newark, NY". A place's state is a rule's input: the freight economy reads it every month (data
  // flows.ts seasonMult: PRODUCE_SEASON_OF_STATE, through net.economy.places), and buildNetwork hands one array to both
  // net.places and net.economy.places. So the names and states for words go on a copy of the array, net.places alone;
  // net.economy.places stays the data's own array and its objects are never written. The engine reads net.places for a
  // place's coordinates (the same in the copy) and for the names in its notices.
  const places = [...built.places];
  hubs.forEach((h, i) => {
    const p = PLACE_OF_HUB[i];
    if (p !== undefined && places[p] && places[p]!.name !== h.name) places[p] = { ...places[p]!, name: h.name, state: hubState(built.economy.places, h) };
  });
  // freight.districts: a section of a city goes by its city first, "Chicago (New City)" (placewords.ts), on the same copy, so
  // every screen and every notice of the engine that names the place says it. The data's own name stays in net.economy.places.
  built.places.forEach((p, i) => {
    if (p.city !== undefined) places[i] = { ...p, name: placeName(built, i) };
  });
  notePlaces(cfg, built);
  const net = { ...built, places };
  // token.pro: a private test world is made as one (World.test, which set_pro needs); the engine sets it only with Pro on.
  const w = createWorld({ cfg, net, feeds: { ...neutralFeeds, cycle: syntheticCassCycle({ seed }) }, seed, test: kind === "test" });
  populate(w, openingPopulation(w, kind));
  // The month's books read every posting from here on (books.ts); they only read, so the replay is untouched.
  watchBooks(w);
  return w;
}

export type StartKind = "oo" | "fleet";

/** A human company. The live world only offers the owner-operator start, the same free path every newcomer gets. */
export function joinCompany(w: World, key: string, name: string, hub: string, start: StartKind = "oo", look: "m" | "f" = "m"): Company | null {
  if (!hubs.some((h) => h.id === hub && h.isStarter)) return null;
  if (closedHubRefusal(w, hub) !== null) return null; // freight.openMap: no company starts at a closed hub
  const c = formCompany(w, {
    name: name.trim().slice(0, 32) || "Unnamed Freight",
    role: "carrier",
    homeHubId: hub,
    strategy: `player:${key}`,
    human: true,
    // R1: with guard.dispatcherDefaultOn off, a player's company joins with no bid order, so nothing bids before the
    // player chooses (Julia's "Let the dispatcher bid", the idle card, or the switch). Home time stays. Bots keep theirs.
    // Its own copy, never the module's objects: a world restored from a checkpoint holds copies of the orders companies
    // joined with before it, so one shared with the module would encode differently from the seed's (checkpoint.ts
    // outsideRefs). The same values, so the same world.
    orders: structuredClone(w.cfg.guard.dispatcherDefaultOn ? DEFAULT_ORDERS : DEFAULT_ORDERS.filter((o) => !DISPATCHER_ORDERS.has(o.kind))),
    freePath: start === "oo",
  });
  if (start === "fleet") {
    addTruck(w, c, "owned", "workhorse", "van", false, { odometer: 210_000, milesSinceRebuild: 40_000, builtDay: -700 });
    addTruck(w, c, "owned", "workhorse", "reefer", false, { odometer: 160_000, milesSinceRebuild: 25_000, builtDay: -500 });
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), FLEET_START_EXTRA_FD, `grant:${c.id}:fleet`);
  }
  c.usd.wallet = PLAYER_WALLET_USD;
  // The owner's look is the player's pick at first entry (QA row 9); cosmetic, carried on the join so replays agree.
  const owner = w.staffByCompany.get(c.id)?.find((s) => s.owner);
  if (owner) owner.look = look;
  return c;
}

export const isHuman = (c: Company) => c.strategy.startsWith("player:");

/** A test world's whole history: its seed, the start, and each action with the game minute it was taken. */
export interface TestLog {
  v: 1;
  /** The rules it was played under; a log from older rules can't replay. */
  ruleset?: string;
  /** The live levers it was played under (LEVERS); absent in logs from before the stamp. */
  levers?: string;
  seed: number;
  name: string;
  start: StartKind;
  hub: string;
  /** The owner's look, picked at first entry (absent in older logs: the man's). */
  look?: "m" | "f";
  /** Hours the world ran before the company joined (the warm start); absent in logs from before it, which joined at 0. */
  warm?: number;
  t: number;
  /** Each order with the game minute it was taken; a third entry "brokerage" when the brokerage gave it. */
  acts: ([number, Action] | [number, Action, "brokerage"])[];
}

/**
 * The warm start (the director's ruling 5, 2026-11-02): a new test world runs before the company joins, so a newcomer
 * arrives in a market already moving, at 06:00 as a round clears. No load is planted. Since 0.24.0 it runs to 06:00 of
 * day ten (246 hours, twenty rounds), past the cap's warm week: the cap opens at half NPC volume for the world's first
 * seven days while the cold start's board fills, and a newcomer at day two found few or no paying loads within 300 miles
 * of the big hubs (LAX 13 / 0 / 0 on three seeds; 107 / 37 / 18 at day ten). Day nine still read thin at the smaller
 * hubs (the director's condition, 2026-11-09), so day ten.
 */
export const WARM_HOURS = 246;

/** Steps a world some hours in slices, so the page stays responsive and can show how far it is. */
async function warmUp(w: World, hours: number, onProgress?: (share: number) => void, onHour?: (w: World) => void): Promise<void> {
  while (w.t < hours * 60) {
    const end = performance.now() + 30;
    while (w.t < hours * 60 && performance.now() < end) {
      stepHour(w, ruleBotHook);
      onHour?.(w);
    }
    onProgress?.(w.t / (hours * 60));
    await new Promise((r) => setTimeout(r, 0));
  }
}

/**
 * Where a test world's restore starts when not from the first day: this browser's own copy (testcuts.ts), the world as it
 * stood after the log's first `n` orders, the restore's refusals among them, the carrier's id and the warm start the game's
 * own log names.
 */
export interface TestStart {
  w: World;
  n: number;
  refused: number;
  carrier: number;
  warm: number;
}

/**
 * The worlds this page runs as a test world: each TestGame's, made new, replayed from the first day or opened from a copy.
 * The shared world (live.ts) is never one. Page state only; the world doesn't hold it.
 */
const TEST_WORLDS = new WeakSet<World>();
/** Whether this page runs `w` as a test world (a TestGame's). */
export const isTestWorld = (w: World): boolean => TEST_WORLDS.has(w);

/**
 * A private test world: same rules, nobody else in it, and the only place the clock
 * can pause or speed up. Actions apply the moment they're taken. Its log lets the
 * test build carry the world across visits by replaying it.
 */
export class TestGame {
  readonly kind = "test";
  readonly w: World;
  /** Your carrier, once you've chosen a home hub; null while the world waits for the choice. */
  /**
   * The player's companies (specs/brokerage-rule.md section 2): the carrier, and the brokerage once formed, at most one
   * of each. `player` is the company in view: what the screens show and the orders act for. Switching changes nothing
   * in the world.
   */
  carrier: Company | null = null;
  inView: "carrier" | "brokerage" = "carrier";
  /** Set only by tests; otherwise the brokerage is the carrier's partner (brokerage.ts), so it survives every replay. */
  private brokerageOverride: Company | null | undefined = undefined;
  get brokerage(): Company | null {
    if (this.brokerageOverride !== undefined) return this.brokerageOverride;
    const id = this.carrier?.partnerId;
    return id ? (this.w.companies[id - 1] ?? null) : null;
  }
  set brokerage(c: Company | null) {
    this.brokerageOverride = c;
  }
  get player(): Company | null {
    return this.inView === "brokerage" && this.brokerage ? this.brokerage : this.carrier;
  }
  set player(c: Company | null) {
    this.carrier = c;
  }
  readonly log: TestLog;
  private listeners: ((e: GameEvent) => void)[] = [];

  private constructor(log: TestLog, w: World) {
    this.log = log;
    this.w = w;
    TEST_WORLDS.add(w);
    this.w.listener = (e) => {
      // A screen's handler that throws must not abort the engine's hour (the red team, persistence §6).
      for (const l of this.listeners) {
        try {
          l(e);
        } catch (err) {
          console.error(err);
        }
      }
    };
  }

  /**
   * A new test world: the market's first nine days and six hours without you (the warm start, WARM_HOURS). You arrive
   * with no company and choose your home hub inside the world (Jeff, 2026-11-02); `join` brings the company in at that
   * minute.
   */
  /** `onHour` sees the world after each warm-up hour (the screen samples the hub readings there; it only reads). */
  static async create(onProgress?: (share: number) => void, onHour?: (w: World) => void, seed = Math.floor(Math.random() * 1e9), cfg?: EconomyConfig): Promise<TestGame> {
    const w = newWorld(seed, cfg, "test");
    await warmUp(w, WARM_HOURS, onProgress, onHour);
    return new TestGame({ v: 1, ruleset: RULESET, levers: LEVERS, seed, name: "", start: "oo", hub: "", t: w.t, acts: [] }, w);
  }

  /** Your company joins at this minute, at the hub you chose; the log keeps when, so the world replays the same. */
  join(name: string, start: StartKind, hub: string, look: "m" | "f" = "m"): Company | null {
    if (this.player) return this.player;
    const c = joinCompany(this.w, "test", name, hub, start, look);
    if (!c) return null;
    this.player = c;
    Object.assign(this.log, { name, start, hub, look, warm: this.w.t / 60 });
    return c;
  }

  /**
   * Rebuilds a test world from its log, a slice at a time so the page stays responsive. From the first day, or from `from`,
   * this browser's own copy of the world partway (testcuts.ts): the world as it stood after the log's first `n` orders, which
   * the caller has checked are the saved log's own, with the game's own pointers given back by id; the rest is replayed.
   * `hear` gets the replay's events (the page's records that are kept from events, not read from the world: hear.ts);
   * nothing else hears them. `cfg`: the rules (tests only, as create's).
   */
  static async restore(log: TestLog, onProgress?: (share: number) => void, from?: TestStart | null, hear?: (w: World, e: GameEvent) => void, cfg: EconomyConfig = GAME_CONFIG): Promise<TestGame> {
    let g: TestGame;
    let next = 0;
    if (from) {
      const c = from.w.companies[from.carrier - 1];
      if (!c || c.strategy !== "player:test" || from.n > log.acts.length) throw new Error("not this log's copy");
      // The log as a replay from the first day leaves it: the saved one's head, the join's fields, the orders so far.
      g = new TestGame({ ...log, warm: undefined, t: from.w.t, acts: [] }, from.w);
      g.player = c;
      Object.assign(g.log, { name: log.name, start: log.start, hub: log.hub, look: log.look ?? "m", warm: from.warm });
      g.log.acts = log.acts.slice(0, from.n);
      g.refusedOnRestore = from.refused;
      next = from.n;
    } else {
      const w = newWorld(log.seed, cfg, "test");
      if (log.warm) await warmUp(w, log.warm);
      // A fresh log the replay writes into, as play would; the saved one is only read.
      g = new TestGame({ ...log, warm: undefined, t: w.t, acts: [] }, w);
      g.join(log.name, log.start, log.hub, log.look ?? "m");
      // A log from before the warm start opened at 06:00 of day one, the company already in.
      if (!log.warm) for (let h = 0; h < 6; h++) g.stepHour();
    }
    const listeners = g.listeners;
    g.listeners = hear ? [(e) => hear(g.w, e)] : [];
    const applyDue = () => {
      while (next < log.acts.length && log.acts[next]![0] <= g.w.t) {
        const entry = log.acts[next++]!;
        const [, a, as] = entry;
        // Persistence §6: an order the replay refuses stays in the log (a save of the restored world never loses
        // history silently), and is counted so the page can say so.
        if (!g.act(a, as).ok) {
          g.log.acts.push(entry);
          g.refusedOnRestore++;
        }
      }
    };
    const t0 = g.w.t;
    while (g.w.t < log.t) {
      const end = performance.now() + 30;
      while (g.w.t < log.t && performance.now() < end) {
        applyDue();
        g.stepHour();
      }
      onProgress?.(from ? (g.w.t - t0) / (log.t - t0) : g.w.t / log.t);
      await new Promise((r) => setTimeout(r, 0));
    }
    applyDue();
    g.listeners = listeners;
    return g;
  }

  onEvent(fn: (e: GameEvent) => void): void {
    this.listeners.push(fn);
  }

  /**
   * Applies an order for the company in view, or for `as` when given (the brokerage's first orders, sent as it's
   * formed). The log keeps which company gave it, so a replay acts for the same one.
   */
  act(action: Action, as: "brokerage" | "carrier" | undefined = this.inView === "brokerage" && this.brokerage ? "brokerage" : "carrier"): ActionResult {
    const who = as === "brokerage" ? this.brokerage : this.carrier;
    if (!who) return { ok: false, reason: as === "brokerage" ? "you have no brokerage" : "choose your home hub first" };
    let r: ActionResult;
    try {
      r = applyAction(this.w, who.id, action);
    } catch (e) {
      this.halfDone = true;
      throw e;
    }
    // Page batch P23, item 2: the readings kept for the game minute read afresh after it (actsapplied.ts).
    noteActApplied();
    if (r.ok) this.log.acts.push(as === "brokerage" ? [this.w.t, JSON.parse(JSON.stringify(action)) as Action, as] : [this.w.t, JSON.parse(JSON.stringify(action)) as Action]);
    return r;
  }

  /** Orders a restore's replay refused (kept in the log, persistence §6). */
  refusedOnRestore = 0;
  /**
   * An order threw partway: it isn't in the log, so a replay of the log leaves it out, and no copy of this world is kept
   * from here on (testcuts.ts). An order the engine refuses changes nothing but its own count of refusals, if that.
   */
  halfDone = false;
  /** Persistence §6: the engine threw in an hour; the clock stops here, as the live page's does. */
  broken: { at: number; reason: string } | null = null;

  stepHour(): void {
    stepHour(this.w, ruleBotHook);
    booksAfterHour(this.w);
    this.log.t = this.w.t;
  }
}

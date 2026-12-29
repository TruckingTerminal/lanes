import "./seed.js";
import { EVERY_CITY_OPEN, MAP_OPENS, NEITHER_WAY } from "../../../packages/engine/test/freight-ways.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { h } from "preact";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import {
  addTruck,
  backhaulReading,
  cardBreakEvenAt,
  companyAccount,
  createWorld,
  dispatcherFloorBasis,
  dispatcherWouldBid,
  dispatcherWouldBook,
  dispatchLogOf,
  formCompany,
  fuelPrice,
  hubOpen,
  loadCash,
  loadHaul,
  newStaff,
  placeLegMiles,
  reloadGrade,
  reloadOdds,
  runBoardRound,
  seatDriver,
  teamOf,
  type Company,
  type DispatchLogEntry,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
} from "@lanes/engine";
import { HAUL } from "../src/copy-haul.js";
import { PENDING } from "../src/copy-pending.js";
import { HUB_CARD } from "../src/copy.js";
import { fdFull, hoursLabel, profitSigned } from "../src/format.js";
import { GAME_CONFIG, TestGame } from "../src/game.js";
import { afterSaid, backhaulLine, backhaulShown, basisLine, cashFloorShown, cashTakeLine, daysSaid, haulOf, takeLine } from "../src/haulwords.js";
import { hubFacts } from "../src/hubcard.js";
import { HELP_MAX, helpLine } from "../src/helplines.js";
import { defaultsOrders, didLine, firstOrders, floorAtRound, floorNowPct, sheetChoice } from "../src/limitsui.js";
import { reloadClass, reloadLabel } from "../src/logic.js";
import { S } from "../src/state.js";
import { HaulMark } from "../src/ui/HaulMark.js";
import { cheapOutHelp, LimitsFields } from "../src/ui/LimitsUI.js";
import { faults } from "./helpguard.js";
import { all, draw, withMiniDom } from "./minidom.js";

/**
 * Page batch P90: backhauls on the game's screens. A: one meaning for "Reload: good / fair / poor", the engine's
 * reloadGrade. B: a load's Headhaul or Backhaul mark (loadHaul) on its sheet and its board row. C: the floor a truck's
 * dispatcher prices on (dispatcher.limits.cashFloor: dispatcherFloorBasis, loadCash). D: the backhaul rule's words
 * (dispatcher.backhaul: the floor order's tick, its default, a load the rule takes and the log). Each switch both ways.
 */

const here = dirname(fileURLToPath(import.meta.url));
const src = (...p: string[]): string => readFileSync(join(here, "..", "src", ...p), "utf8");

// The page's config, breakdowns and the unlock ladder off, the limits on with no home region, as the engine's own tests run.
const BASE: EconomyConfig = {
  ...applyLevers(GAME_CONFIG, NEITHER_WAY),
  breakdowns: { ...GAME_CONFIG.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...GAME_CONFIG.unlockLadder, enabled: false, beta: { ...GAME_CONFIG.unlockLadder.beta, enabled: false } },
  dispatcher: { ...GAME_CONFIG.dispatcher, limits: { ...GAME_CONFIG.dispatcher.limits, enabled: true, defaultRegionMi: null } },
};
const cfgWith = (backhaul: boolean, cashFloor: boolean, more: Record<string, unknown> = {}) =>
  applyLevers(BASE, { "dispatcher.backhaul.enabled": backhaul, "dispatcher.limits.cashFloor.enabled": cashFloor, ...more });
const net = buildNetwork(hubs, BASE);
const hubIdx = (id: string) => net.hubs.findIndex((x) => x.id === id);
const DAL = hubIdx("DAL");
const HOU = hubIdx("HOU");
const OKC = hubIdx("OKC");
const DAY = BASE.time.gameMinutesPerDay;
const HOUR = 60;
const HOME: StandingOrder = { kind: "homeTime", afterDays: 21, restDays: 5 };
const BIDS: StandingOrder = { kind: "bid", maxDeadheadMi: 150, price: { mode: "breakEvenPlus", pct: 0 } };
const floorOrder = (cheapOut: boolean): StandingOrder => ({ kind: "floor", breakEvenPlusPct: 0, ...(cheapOut ? { cheapOut: true } : {}) });

/** The van reload index at a hub, the mean over every hub held at 1. */
function setIndex(w: World, hub: number, v: number): void {
  w.reloadIndex[hub * 3] = v;
  w.reloadMean[0] = 1;
}

/** A hub's van reload odds (reloadOdds: its imbalance times its index over the mean) set to `odds`. */
function setOdds(w: World, hub: number, odds: number): void {
  setIndex(w, hub, odds / w.net.hubs[hub]!.imbalance.van);
}
const rank = (g: string): number => ["poor", "fair", "good"].indexOf(g);

/** A world with no loads at a round's minute; Dallas slow for vans, Houston less so, the rest even. */
function world(cfg: EconomyConfig): World {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 11 });
  w.loads.clear();
  w.t = 2 * DAY + 6 * HOUR;
  for (let i = 0; i < net.hubs.length; i++) setIndex(w, i, 1);
  setIndex(w, DAL, 0.3);
  setIndex(w, HOU, 0.6);
  return w;
}

function setCash(w: World, c: Company, fd: number): void {
  const now = w.ledger.balance(companyAccount(c.id));
  if (fd > now) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), fd - now, "test");
  else if (fd < now) w.ledger.post(w.t, companyAccount(c.id), "sink:test", now - fd, "test");
}

/** A person's carrier homed at Atlanta, so Dallas is away. */
function company(w: World, orders: StandingOrder[]): Company {
  const c = formCompany(w, { name: "Mine", role: "carrier", homeHubId: "ATL", strategy: "test", orders: [], freePath: false, human: true });
  c.orders = orders;
  c.firstHandBidDay = 0;
  setCash(w, c, 400_000);
  c.authority.since -= 400;
  return c;
}

/** An owned van at `hub`, idle `idleFor` minutes, driven by the owner or a hired driver. */
function truckAt(w: World, c: Company, hub: number, idleFor: number, owner = true): Truck {
  const truck = addTruck(w, c, "owned", "workhorse", "van");
  let s = owner ? w.staffByCompany.get(c.id)!.find((x) => x.owner && !x.truckId) : undefined;
  if (!s) {
    s = newStaff(w, "driver", 0.6, 0.6);
    s.status = "employed";
    s.companyId = c.id;
    s.owner = owner;
    s.pay = owner ? w.cfg.labor.owner.driverPayPerMile : 0.6;
    w.staffByCompany.get(c.id)!.push(s);
  }
  seatDriver(w, s, truck);
  truck.place = truck.targetPlace = PLACE_OF_HUB[hub]!;
  truck.hub = truck.targetHub = hub;
  truck.idleSinceT = w.t - idleFor;
  return truck;
}

/** An open van load, posted for the round about to run. */
function load(w: World, from: number, to: number): Load {
  const fromPlace = PLACE_OF_HUB[from]!;
  const toPlace = PLACE_OF_HUB[to]!;
  const miles = Math.round(placeLegMiles(w, fromPlace, toPlace));
  const lane = net.lanes.find((l) => l.origin === from && l.dest === to);
  const l: Load = {
    id: w.nextLoadId++, laneId: lane?.id ?? 0, origin: from, dest: to, miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: 30, bookNow: 30,
    postedRound: w.round + 1, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: fromPlace, destPlace: toPlace, appointmentT: 1e12, slotT: 0, routeHours: miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
  };
  w.loads.set(l.id, l);
  return l;
}
const priceAt = (L: Load, rate: number) => {
  L.ceiling = L.bookNow = rate;
};

/** One owner-driven van at Dallas, idle `idleFor`, its company's floor ticked or not, and one load Dallas to Houston. */
function setUp(backhaul: boolean, cashFloor: boolean, idleFor = 0, cheapOut = true, more: Record<string, unknown> = {}) {
  const w = world(cfgWith(backhaul, cashFloor, more));
  const c = company(w, [HOME, BIDS, floorOrder(cheapOut)]);
  const truck = truckAt(w, c, DAL, idleFor);
  const L = load(w, DAL, HOU);
  const card = cardBreakEvenAt(w, truck, L, teamOf(w, c), fuelPrice(w));
  return { w, c, truck, L, card };
}

const helpOf = (key: string, arg = ""): string => helpLine(key, arg)!;
const HTML_CLASSES = ["HTMLElement", "HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement", "HTMLButtonElement"];
const hadHtml = new Set(HTML_CLASSES.filter((k) => k in globalThis));
const was = { game: S.game, selTruck: S.selTruck };
beforeAll(() => {
  const gl = globalThis as Record<string, unknown>;
  if (!("localStorage" in gl) || !gl.localStorage) {
    const m = new Map<string, string>();
    gl.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  }
  for (const k of HTML_CLASSES) if (!(k in gl)) gl[k] = class {};
});
afterEach(() => {
  S.game = was.game;
  S.selTruck = was.selTruck;
});
afterAll(() => {
  for (const k of HTML_CLASSES) if (!hadHtml.has(k)) delete (globalThis as Record<string, unknown>)[k];
});

/** A session the page's screens read: the world, and the company as the player's and the carrier. */
const session = (w: World, c: Company) => ({ w, player: c, carrier: c, kind: "test" }) as never;

// --- A: one meaning for "Reload: good / fair / poor" -------------------------------------------------------------------

/** The page's old words, on reloadOdds and its own thresholds, for the comparison. */
const oldWord = (w: World, hub: number): string => {
  const r = reloadOdds(w, hub, "van");
  return r >= 1.25 ? "good" : r >= 0.8 ? "fair" : "poor";
};

describe("A: the reload's word is the engine's reloadGrade", () => {
  let g: TestGame;
  beforeAll(async () => {
    g = await TestGame.create(undefined, undefined, 9_090, applyLevers(GAME_CONFIG, { "population.humansOnly.enabled": true, "population.dial.enabled": false, "freight.workingTrucks.enabled": true, "freight.followTrucks.enabled": true, ...MAP_OPENS }));
  }, 120_000);

  it("with freight.openMap on, an open city under the open cities' mean reads fair or poor where the old words said good", () => {
    const w = g.w;
    S.game = g as never;
    const open = w.net.hubs.map((_, i) => i).filter((i) => hubOpen(w, i));
    expect(open.length).toBeGreaterThan(1);
    // Every open city at the same index, the mean over every hub held low as the closed ones hold it: each open city is at
    // the open cities' mean, and over the mean of all.
    for (const i of open) w.reloadIndex[i * 3] = 1;
    w.reloadMean[0] = 0.3;
    let differs = 0;
    for (const i of open) {
      expect(reloadLabel(i, "van")).toBe(reloadGrade(w, i, "van"));
      if (oldWord(w, i) === "good" && reloadLabel(i, "van") !== "good") differs++;
      expect(hubFacts(w, i).freight).toContain(HUB_CARD.reload(reloadGrade(w, i, "van")));
    }
    expect(differs).toBeGreaterThan(0);
    // A city a third under the others reads under "good" by the engine's measure, where the old words said good.
    const low = open.find((i) => w.net.hubs[i]!.imbalance.van <= 1.2)!;
    w.reloadIndex[low * 3] = 0.6;
    expect(oldWord(w, low)).toBe("good");
    expect(["fair", "poor"]).toContain(reloadLabel(low, "van"));
    expect(reloadClass(low, "van")).toBe(reloadLabel(low, "van") === "poor" ? "bad" : "");
  });

  it.each([
    ["with freight.openMap off", BASE],
    ["with every city open and each one's freight by its own trucks", applyLevers(BASE, { ...EVERY_CITY_OPEN, "freight.followTrucks.enabled": true })],
  ])("%s, every city reads as before", (_, cfg) => {
    const w = world(cfg);
    S.game = session(w, company(w, []));
    for (let i = 0; i < w.net.hubs.length; i++) {
      w.reloadIndex[i * 3] = 0.2 + (i % 9) * 0.15;
      expect(reloadLabel(i, "van")).toBe(oldWord(w, i));
      expect(reloadClass(i, "van")).toBe(oldWord(w, i) === "good" ? "good" : oldWord(w, i) === "fair" ? "" : "bad");
    }
  });

  it("no screen grades a market with the page's own 0.8 and 1.25", () => {
    expect(src("logic.tsx")).not.toMatch(/reloadOdds\(S\.game/);
    expect(src("hubcard.ts")).not.toMatch(/reload >= 1\.25/);
  });
});

// --- B: the Headhaul and Backhaul marks ----------------------------------------------------------------------------------

describe("B: a load's Headhaul or Backhaul mark", () => {
  it("is loadHaul's word, with its help line; a load between two markets of the same word draws nothing", async () => {
    const w = world(BASE);
    // Dallas poor, Houston good, Oklahoma City and Atlanta both fair (Atlanta's odds a half higher, the same word).
    setOdds(w, DAL, 0.5);
    setOdds(w, HOU, 1.5);
    setOdds(w, OKC, 0.85);
    setOdds(w, hubIdx("ATL"), 1.2);
    expect([DAL, HOU, OKC, hubIdx("ATL")].map((i) => reloadGrade(w, i, "van"))).toEqual(["poor", "good", "fair", "fair"]);
    const back = load(w, DAL, HOU);
    const head = load(w, HOU, DAL);
    const flat = load(w, OKC, hubIdx("ATL"));
    expect([loadHaul(w, back), loadHaul(w, head), loadHaul(w, flat)]).toEqual(["backhaul", "headhaul", "neither"]);
    expect([haulOf(w, back), haulOf(w, head), haulOf(w, flat)]).toEqual(["backhaul", "headhaul", null]);
    // Two good markets far apart in their odds: the same word, so no mark.
    setOdds(w, OKC, 1.3);
    setOdds(w, hubIdx("ATL"), 3);
    expect(haulOf(w, flat)).toBe(null);
    await withMiniDom((root) => {
      for (const [l, word, key] of [[back, HAUL.word.backhaul, "load.backhaul"], [head, HAUL.word.headhaul, "load.headhaul"]] as const) {
        draw(root, h(HaulMark, { w, l }));
        const m = all(root).find((e) => (e.getAttribute("class") ?? "").split(" ").includes("haulmark"))!;
        expect(m.textContent).toBe(word);
        expect(m.getAttribute("data-help")).toBe(key);
        expect(faults(root)).toEqual([]);
      }
      draw(root, h(HaulMark, { w, l: flat }));
      expect(all(root).some((e) => (e.getAttribute("class") ?? "").includes("haulmark"))).toBe(false);
    });
  });

  it("its help lines fit, and the mark agrees with the sheet's Reload word: no Backhaul at poor, no Headhaul at good", () => {
    for (const k of ["load.backhaul", "load.headhaul"]) expect(helpOf(k).length).toBeLessThanOrEqual(HELP_MAX);
    expect(helpOf("load.backhaul")).toContain("ends in a busier market than it starts in");
    expect(helpOf("load.headhaul")).toContain("ends in a quieter market than it starts in");
    const w = world(BASE);
    S.game = session(w, company(w, []));
    const odds = [0.3, 0.7, 0.9, 1.1, 1.3, 2];
    let backs = 0;
    let heads = 0;
    for (const a of odds)
      for (const b of odds) {
        setOdds(w, DAL, a);
        setOdds(w, HOU, b);
        const L = load(w, DAL, HOU);
        const mark = haulOf(w, L);
        const word = reloadLabel(HOU, "van");
        if (mark === "backhaul") {
          backs++;
          expect(word).not.toBe("poor");
          expect(rank(word)).toBeGreaterThan(rank(reloadLabel(DAL, "van")));
        }
        if (mark === "headhaul") {
          heads++;
          expect(word).not.toBe("good");
          expect(rank(word)).toBeLessThan(rank(reloadLabel(DAL, "van")));
        }
        if (mark === null) expect(word).toBe(reloadLabel(DAL, "van"));
      }
    expect(backs).toBeGreaterThan(0);
    expect(heads).toBeGreaterThan(0);
  });

  it("the load sheet shows it beside the Reload line, and a board row in its foot, never beside the rate", () => {
    const board = src("ui", "panels", "Board.tsx");
    expect(board).toMatch(/LOAD\.reloadValue\(reloadLabel\(l\.dest, l\.equipment\), Math\.round\(r\.reloadMi\)\)\}<HaulBeside w=\{w\} l=\{l\} \/>/);
    const card = board.slice(board.indexOf("export function LoadCard"), board.indexOf("function NonePaysCard"));
    const foot = card.slice(card.indexOf('<span class="chips lcfoot">'));
    expect(foot).toContain("<HaulMark w={w} l={l} compact />");
    expect(card.slice(0, card.indexOf('<span class="chips lcfoot">'))).not.toContain("<HaulMark");
    expect(src("ui", "panels", "Loads.tsx")).toContain("<HaulMark w={w} l={l} />");
    // The mark never breaks inside itself, and the foot wraps rather than widening the row.
    const css = src("page.html");
    expect(css).toMatch(/\.haulmark \{[^}]*white-space: nowrap/);
    expect(css).toMatch(/\.chips \{[^}]*flex-wrap: wrap/);
  });
});

// --- C: the cash floor's words -------------------------------------------------------------------------------------------

describe("C: the floor the dispatcher prices on (dispatcher.limits.cashFloor)", () => {
  it("the desk's line says the basis and why: waiting with its hours, sat, hired, pay leaving, no driver", () => {
    const wait = setUp(false, true, 6 * HOUR);
    const b = dispatcherFloorBasis(wait.w, wait.c, wait.truck);
    expect(b.why).toBe("waiting");
    expect(basisLine(wait.w, wait.c, wait.truck)).toBe(HAUL.basisWaiting(null, afterSaid(b.afterHours), hoursLabel(Math.floor(b.hours))));
    const sat = setUp(false, true, 30 * HOUR);
    expect(dispatcherFloorBasis(sat.w, sat.c, sat.truck).why).toBe("sat");
    expect(basisLine(sat.w, sat.c, sat.truck)).toBe(HAUL.basisSat(null, hoursLabel(Math.floor(dispatcherFloorBasis(sat.w, sat.c, sat.truck).hours))));
    expect(HAUL.basisSat(null, "1 d")).toMatch(/adds cash\. The load has to cover fuel, tolls and wear, but not your own pay/);
    const hired = setUp(false, true, 30 * HOUR);
    const t2 = truckAt(hired.w, hired.c, DAL, 30 * HOUR, false);
    expect(basisLine(hired.w, hired.c, t2)).toBe(HAUL.basisHired(`Truck ${2}`));
    const leaves = setUp(false, true, 30 * HOUR, true, { "labor.owner.drawStays": false });
    expect(basisLine(leaves.w, leaves.c, leaves.truck)).toBe(HAUL.basisPayLeaves(null));
    const none = setUp(false, true, 30 * HOUR);
    none.truck.driverId = 0;
    expect(basisLine(none.w, none.c, none.truck)).toBe(HAUL.basisNoDriver(null));
  });

  it("with the switch off nothing of it is drawn", () => {
    const off = setUp(false, false, 30 * HOUR);
    expect(cashFloorShown(off.w)).toBe(false);
    expect(basisLine(off.w, off.c, off.truck)).toBeNull();
    expect(cashTakeLine(off.w, off.c, off.truck, off.L, off.card * 0.9)).toBeNull();
  });

  it("a load taken on the cash basis under the card's break-even says how far under and what it adds to cash", () => {
    for (const on of [false, true]) {
      const { w, c, truck, L, card } = setUp(false, on, 30 * HOUR, false);
      const r = backhaulReading(w, truck, L)!;
      const rate = (r.cashBreakEven + r.breakEven) / 2;
      const line = cashTakeLine(w, c, truck, L, rate);
      if (!on) {
        expect(line).toBeNull();
        continue;
      }
      expect(line).toBe(HAUL.cashTake((r.breakEven - rate).toFixed(2), profitSigned(loadCash(w, truck, L, rate).addsFd)));
      expect(loadCash(w, truck, L, rate).addsFd).toBeGreaterThan(0);
      // At or over the card's break-even, nothing to say; a truck still waiting is on the card's.
      expect(cashTakeLine(w, c, truck, L, r.breakEven + 0.1)).toBeNull();
      truck.idleSinceT = w.t - 2 * HOUR;
      expect(cashTakeLine(w, c, truck, L, rate)).toBeNull();
    }
  });

  it("the desk draws the line under the floor, the cards add it after the dispatcher's own line", () => {
    expect(src("ui", "panels", "Dispatcher.tsx")).toMatch(/\{basis \? <p class="small muted deskbasis">\{basis\}<\/p> : null\}/);
    expect(src("ui", "LimitsUI.tsx")).toMatch(/takeLine\(w, c, t, l, x\.bid\.rate, x\.bid\.backhaul\)/);
    expect(src("sitsui.ts")).toMatch(/withTake\(promiseLine\(w, c, t, ans, trailer\), bl \? takeLine\(w, c, t, bl, b\.rate, b\.backhaul, b\.dhMi\) : null\)/);
  });
});

// --- D: the backhaul rule's words ----------------------------------------------------------------------------------------

describe("D1: the floor order's tick", () => {
  it("with the rule on, its line says what it does and the 12% line goes; off, as today", async () => {
    for (const on of [false, true]) {
      const { w, c } = setUp(on, false, 0, false);
      S.game = session(w, c);
      expect(cheapOutHelp(w)).toBe(on ? "desk.cheapOutRule" : "desk.cheapOut");
      await withMiniDom((root) => {
        draw(root, h(LimitsFields, { region: null, cheapOut: false, only: "cheapOut" }));
        const text = root.textContent;
        const box = all(root).find((e) => e.getAttribute("id") === "o-cheapout")!;
        expect(box.getAttribute("data-help")).toBe(on ? "desk.cheapOutRule" : "desk.cheapOut");
        expect(text).toContain(PENDING.limitsCheapOut);
        expect(text.includes(HAUL.cheapOutRule)).toBe(on);
        expect(text.includes("It can lose up to")).toBe(!on);
        expect(faults(root)).toEqual([]);
      });
    }
    expect(HAUL.cheapOutRule).toMatch(/toward a town where the truck won't wait as long\. It asks for the most that load will pay/);
    expect(HAUL.cheapOutRule).toMatch(/never takes one that costs more than driving there empty/);
    expect(helpOf("desk.cheapOutRule").length).toBeLessThanOrEqual(HELP_MAX);
  });
});

describe("D2: ticked by default with the rule on", () => {
  it("a new dispatcher's first orders, the sheet's choice and Defaults tick it; off, as today", () => {
    for (const on of [false, true]) {
      const { w } = setUp(on, false);
      const floor = firstOrders(w).find((o) => o.kind === "floor") as Extract<StandingOrder, { kind: "floor" }>;
      expect(floor.cheapOut === true).toBe(on);
      const fresh = company(w, [HOME]);
      expect(sheetChoice(w, fresh).cheapOut).toBe(on);
      const def = defaultsOrders(w, fresh).find((o) => o.kind === "floor") as Extract<StandingOrder, { kind: "floor" }>;
      expect(def.cheapOut === true).toBe(on);
    }
  });

  it("a company's saved orders are never changed: a bidding company's own tick stands", () => {
    const { w } = setUp(true, false);
    const mine = company(w, [HOME, BIDS, floorOrder(false)]);
    const before = JSON.stringify(mine.orders);
    expect(sheetChoice(w, mine).cheapOut).toBe(false);
    expect(JSON.stringify(mine.orders)).toBe(before);
  });
});

describe("D3: a load the rule takes", () => {
  it("the line reads the mark's figures: under break-even, the cash, the waiting saved and the empty run", () => {
    const { w, c, truck, L, card } = setUp(true, false);
    priceAt(L, 0.85 * card);
    const b = dispatcherWouldBid(w, c, truck, w.t)!.bids.find((x) => x.loadId === L.id)!;
    const m = b.backhaul!;
    expect(m).toBeDefined();
    const line = takeLine(w, c, truck, L, b.rate, m)!;
    const saved = daysSaid(m.savedDays);
    const run = fdFull(Math.round(m.emptyRunFd));
    expect(line).toBe(Math.round(m.cashFd) >= 0 ? HAUL.takeAdds(HAUL.beUnder((m.breakEven - b.rate).toFixed(2)), profitSigned(m.cashFd), saved, run) : HAUL.takeCosts(fdFull(Math.round(-m.cashFd)), run, saved));
    // A dearer price takes cash, said with no joke; a cheaper still adds it.
    const costs = { ...m, cashFd: -180, emptyRunFd: 610, savedDays: 3 };
    expect(backhaulLine(w, costs, 1)).toBe("A cheap way out: it takes 180 FD from cash, compared with 610 FD to drive there empty, and it saves about 3 days of waiting.");
    const adds = { ...m, breakEven: 2.5, cashFd: 240, emptyRunFd: 610, savedDays: 0.5 };
    expect(backhaulLine(w, adds, 2.1)).toBe("A cheap way out: 0.40/mi under break-even, but it adds +240 FD to cash, saves about half a day of waiting and beats spending 610 FD to drive there empty.");
  });

  it("the look's booking carries it too", () => {
    const { w, c, truck, L, card } = setUp(true, false);
    c.orders = [...c.orders, { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 150 }];
    priceAt(L, 0.85 * card);
    w.t += HOUR;
    const k = dispatcherWouldBook(w, c, truck)!;
    expect(k.backhaul).toBeDefined();
    expect(takeLine(w, c, truck, L, k.bookNow, k.backhaul, k.dhMi)).toBe(backhaulLine(w, k.backhaul!, k.bookNow));
  });

  it("days of waiting saved read as people say them", () => {
    expect([0.5, 1, 1.5, 2, 2.5, 3, 0.2, 2.2].map(daysSaid)).toEqual(["about half a day", "about a day", "about a day and a half", "about 2 days", "about 2 and a half days", "about 3 days", "about half a day", "about 2 days"]);
  });
});

describe("D4: the Dispatcher's log", () => {
  it("a won bid the rule took reads as a cheap way out with its figures; off, nothing is added", () => {
    const { w, c, truck, L, card } = setUp(true, false);
    priceAt(L, 0.85 * card);
    S.game = session(w, c);
    runBoardRound(w);
    const e = dispatchLogOf(w, c.id).find((x): x is Extract<DispatchLogEntry, { kind: "bid" }> => x.kind === "bid" && x.loadId === L.id)!;
    expect(e.result).toBe("won");
    const line = didLine(w, c, e)!;
    expect(line).toContain(backhaulLine(w, e.backhaul!, e.rate, true)!);
    expect(line).toContain("A cheap way out:");
    void truck;
    // The same entry with the switch off: the line as before.
    const wasCfg = w.cfg;
    w.cfg = applyLevers(wasCfg, { "dispatcher.backhaul.enabled": false });
    try {
      expect(backhaulShown(w)).toBe(false);
      expect(didLine(w, c, e)).not.toContain("A cheap way out");
    } finally {
      w.cfg = wasCfg;
    }
  });

  it("a booking the rule made reads the same", () => {
    const { w, c, L, card } = setUp(true, false);
    c.orders = [...c.orders, { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 150 }];
    priceAt(L, 0.85 * card);
    S.game = session(w, c);
    const e = { kind: "book", t: w.t, truckId: 1, loadId: L.id, via: "bookNow", rate: L.bookNow, bookNow: L.bookNow, floorRate: L.bookNow, netFd: -50, backhaul: { breakEven: 2.5, ordinary: 2.5, least: 2, bound: "emptyRun", waitHereDays: 4, waitThereDays: 1, savedDays: 3, emptyRunFd: 610, cashFd: -180 } } as unknown as DispatchLogEntry;
    expect(afterSaid(24)).toBe("a day");
    expect(afterSaid(48)).toBe("2 days");
    expect(didLine(w, c, e)).toMatch(/\d\. A cheap way out: it took 180 FD/);
    expect(didLine(w, c, e)).toContain(" A cheap way out: it took 180 FD from cash, compared with 610 FD to drive there empty, and it saved about 3 days of waiting.");
  });
});

describe("D5 and E: with the rule off nothing of D is drawn; every new line has its help", () => {
  it("off: the tick's words, help and default are today's, and no take line is drawn", () => {
    const { w, c, truck, L, card } = setUp(false, false);
    expect(backhaulShown(w)).toBe(false);
    priceAt(L, 0.85 * card);
    const m = { breakEven: 2.5, ordinary: 2.5, least: 2, bound: "emptyRun", hereHub: 0, waitHereDays: 4, waitThereDays: 1, savedDays: 3, emptyRunFd: 610, cashFd: -180 } as const;
    expect(backhaulLine(w, m, 2)).toBeNull();
    expect(takeLine(w, c, truck, L, 2, m)).toBeNull();
    expect(helpOf("desk.cheapOut")).toBe("Lets the dispatcher take a small loss to get a truck out of a town where nothing pays, rather than leave it sitting.");
  });

  it("every new help line is in her length", () => {
    for (const k of ["load.backhaul", "load.headhaul", "desk.cheapOutRule"]) {
      const l = helpOf(k);
      expect(l.length).toBeLessThanOrEqual(HELP_MAX);
      expect(l.length).toBeGreaterThan(40);
    }
  });
});

describe("F: the desk's floor for an idle truck (floorNowPct) with the rules on", () => {
  it("reads the floor order's margin, eased as the truck sits, the same with the cash floor and the backhaul rule on or off", () => {
    for (const idleFor of [0, 40 * HOUR]) {
      const read = (backhaul: boolean, cashFloor: boolean, cheapOut: boolean): { now: number; atRound: number } => {
        const { w, c, truck } = setUp(backhaul, cashFloor, idleFor, cheapOut);
        c.orders = [HOME, BIDS, { kind: "floor", breakEvenPlusPct: 0.2, ...(cheapOut ? { cheapOut: true } : {}) }];
        expect(truck.status).toBe("idle");
        return { now: floorNowPct(w, c, truck), atRound: floorAtRound(w, c, truck) };
      };
      const off = read(false, false, false);
      for (const [backhaul, cashFloor, cheapOut] of [[true, true, true], [true, false, true], [false, true, false], [true, true, false]] as const) {
        const on = read(backhaul, cashFloor, cheapOut);
        expect(on.now).toBeCloseTo(off.now, 9);
        expect(on.atRound).toBeCloseTo(off.atRound, 9);
      }
      if (idleFor === 0) expect(off.now).toBeCloseTo(0.2, 6);
      else expect(off.now).toBeLessThan(0.2);
      expect(off.now).toBeGreaterThanOrEqual(0);
    }
  });
});

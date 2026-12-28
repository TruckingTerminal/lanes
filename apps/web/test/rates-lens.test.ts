import "./seed.js";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EQUIPMENT, hubMiles, planIndex, type World } from "@lanes/engine";
import { TestGame } from "../src/game.js";
import { S } from "../src/state.js";
import { emptyRun } from "../src/rolling.js";
import { bestMarkets, freeHub, lensOn, marketEq, markets, movers, pickPerDay, quarterOf, rankMarkets, REACH_MI, sendWhy, stillThere, toggleLens, trendOf, trendReady, worthOf, type Market } from "../src/marketlens.js";
import { GAME_RUN } from "./gamerun.js";

const src = (...p: string[]) => readFileSync(new URL(`../src/${p.join("/")}`, import.meta.url), "utf8");
/** markets() is kept for the game hour: a test that sets figures by hand moves the clock on an hour to read them afresh. */
const tick = (w: World) => (w.t += 60);
const set = (w: World, hub: number, eq: (typeof EQUIPMENT)[number], ratio: number, reload: number) => {
  const k = planIndex(hub, EQUIPMENT.indexOf(eq));
  w.lastRatioEq[k] = ratio;
  w.reloadIndex[k] = reload;
};
const mk = (i: number, day: number | null, ratio = 1, n = 3): Market => ({ i, ratio, reload: ratio, band: "fair", trend: 0, n, rate: 3, pay: 1000, share: Math.min(1, ratio), profit: day, days: day === null ? null : 1, day, rank: 0 });

describe("the market's bands and moves", () => {
  it("bands by rank of a day's pay: the best quarter hot, the last quarter and any market with no load slow; ties by loads a truck, posted loads, hub order", () => {
    // Sixty markets, all with loads: always 15 hot, 15 slow, 30 fair, by the figure.
    const all = Array.from({ length: 60 }, (_, i) => mk(i, 100 + i));
    rankMarkets(all, 15);
    expect(all.filter((m) => m.band === "hot").map((m) => m.i).sort((a, b) => a - b)).toEqual(Array.from({ length: 15 }, (_, k) => 45 + k));
    expect(all.filter((m) => m.band === "slow")).toHaveLength(15);
    expect(all[59]!.rank).toBe(1);
    // Everything the same: still 15 hot, the ties by loads a truck, then hub order; with the same pay, more posted loads stand higher.
    const flat = Array.from({ length: 60 }, (_, i) => mk(i, 500, 1, 2));
    flat[40]!.ratio = 2;
    flat[30]!.n = 9;
    rankMarkets(flat, 15);
    expect(flat.filter((m) => m.band === "hot")).toHaveLength(15);
    expect([flat[30]!.rank, flat[40]!.rank, flat[0]!.rank, flat[1]!.rank]).toEqual([1, 2, 3, 4]);
    // One rich load alone ranks under a market with many that pay a little less; a market that loses money gets no help from having few.
    const lone = mk(0, 4350, 2.5, 1);
    const many = mk(1, 2481, 1.5, 18);
    rankMarkets([lone, many], 1);
    expect([many.rank, lone.rank]).toEqual([1, 2]);
    expect(stillThere(1)).toBe(0.5);
    expect(worthOf(mk(2, -100, 1, 1))).toBe(-100);
    expect(worthOf(mk(3, null))).toBe(-Infinity);
    // No load posted: slow, wherever its loads a truck stands; the hot quarter stays 15 from the rest.
    const few = Array.from({ length: 60 }, (_, i) => mk(i, i < 20 ? null : i, 6));
    rankMarkets(few, 15);
    expect(few.slice(0, 20).every((m) => m.band === "slow")).toBe(true);
    expect(few.filter((m) => m.band === "hot")).toHaveLength(15);
    expect(trendOf(2.4, 2)).toBe(1);
    expect(trendOf(2.2, 2)).toBe(0);
    expect(trendOf(1.6, 2)).toBe(-1);
    // Small figures need the 0.15 too: 0.6 against 0.5 is 20% but only 0.1 loads a truck.
    expect(trendOf(0.6, 0.5)).toBe(0);
    expect(trendOf(0.5, 0.6)).toBe(0);
  });

  it("prices each market's best three loads for the truck, a quarter of them hot in every trailer, and says no move until the world has a week of rounds", async () => {
    const g = await TestGame.create(undefined, undefined, 81_101, GAME_RUN);
    const c = g.join("Lens Freight", "fleet", "DAL")!;
    const w = g.w;
    const t = w.trucksByCompany.get(c.id)![0]!;
    for (const eq of EQUIPMENT) {
      const m = markets(w, eq, c, eq === t.trailer ? t : undefined);
      expect(m).toHaveLength(w.net.hubs.length);
      const withLoads = m.filter((x) => x.day !== null).length;
      expect(m.filter((x) => x.band === "hot")).toHaveLength(Math.min(quarterOf(w), withLoads));
      // The hot ones are worth the most (a day's pay, and loads enough to find one); none with no load is anything but slow.
      const hotLeast = Math.min(...m.filter((x) => x.band === "hot").map(worthOf));
      expect(m.filter((x) => x.band !== "hot" && x.day !== null).every((x) => worthOf(x) <= hotLeast)).toBe(true);
      expect(m.filter((x) => x.day === null).every((x) => x.band === "slow")).toBe(true);
    }
    // A market whose loads are all held off the board has none to book: slow, though its loads still count as posted.
    const eq = t.trailer;
    const best = markets(w, eq, c, t).find((x) => x.rank === 1)!;
    const held = [...w.loads.values()].filter((l) => l.status === "open" && l.equipment === eq && l.origin === best.i && !l.hold);
    for (const l of held) l.hold = { brokerId: 1, until: w.t + 10_000, declinable: false };
    tick(w);
    const after = markets(w, eq, c, t)[best.i]!;
    expect(after.day).toBeNull();
    expect(after.band).toBe("slow");
    expect(after.n).toBe(best.n);
    for (const l of held) delete l.hold;
    // The moves wait for the smoothing's rounds; then the largest moves first, three each way.
    w.round = w.cfg.rates.reloadSmoothingRounds - 1;
    tick(w);
    expect(trendReady(w)).toBe(false);
    expect(markets(w, "van").every((x) => x.trend === 0)).toBe(true);
    expect(movers(w, "van")).toEqual({ up: [], down: [] });
    w.round = w.cfg.rates.reloadSmoothingRounds;
    for (let i = 0; i < w.net.hubs.length; i++) set(w, i, "van", 1, 1);
    set(w, 3, "van", 2, 1);
    set(w, 4, "van", 3, 1);
    set(w, 5, "van", 1.3, 1);
    set(w, 6, "van", 1.3, 1);
    set(w, 7, "van", 0.5, 1);
    tick(w);
    const mv = movers(w, "van");
    expect(mv.up.map((x) => x.i)).toEqual([4, 3, 5]);
    expect(mv.down.map((x) => x.i)).toEqual([7]);
  }, 120_000);
});

describe("the three best markets for a truck", () => {
  it("scores by profit a day with the empty run in it: a far rich market loses to a near good one", () => {
    const far = mk(1, null);
    Object.assign(far, { profit: 3000, days: 2, share: 1 });
    const near = mk(2, null);
    Object.assign(near, { profit: 1500, days: 1, share: 1 });
    // Far: 900 FD and a day and a fifth empty; near: 100 FD and a third of a day.
    expect(pickPerDay(far, 900, 1.2)).toBeCloseTo((3000 * 0.75 - 900) / 3.2, 9);
    expect(pickPerDay(near, 100, 1 / 3)).toBeGreaterThan(pickPerDay(far, 900, 1.2));
    // Where it stands, no run: the market's own pay a day; a market where few trucks get a load counts that share.
    expect(pickPerDay(near, 0, 0)).toBe(1500);
    near.share = 0.5;
    expect(pickPerDay(near, 0, 0)).toBe(750);
  });

  it("from where an idle truck stands: markets within reach with a load to book, the run priced as the Truck card prices it", async () => {
    const g = await TestGame.create(undefined, undefined, 81_102, GAME_RUN);
    const c = g.join("Pick Freight", "fleet", "DAL")!;
    const w = g.w;
    const t = w.trucksByCompany.get(c.id)![0]!;
    expect(t.status).toBe("idle");
    const picks = bestMarkets(w, c, t, t.trailer);
    expect(picks.length).toBeGreaterThan(0);
    expect(picks.length).toBeLessThanOrEqual(3);
    for (const p of picks) {
      expect(p.m.day).not.toBeNull();
      expect(p.here ? 0 : hubMiles(w, t.hub, p.m.i)).toBeLessThanOrEqual(REACH_MI);
      if (p.here) expect(p.run).toBeNull();
      else expect(p.run!.runFd).toBe(emptyRun(w, t, t.hub, p.m.i).runFd);
      if (p.here) expect(p.perDay).toBeCloseTo((p.m.profit! * p.m.share) / p.m.days!, 6);
    }
    for (let i = 1; i < picks.length; i++) expect(picks[i - 1]!.perDay).toBeGreaterThanOrEqual(picks[i]!.perDay);
    // A near market whose loads all pay far more comes first.
    const near = w.net.hubs.map((_, i) => i).find((i) => i !== t.hub && hubMiles(w, t.hub, i) < 300 && markets(w, t.trailer, c, t)[i]!.day !== null);
    if (near !== undefined) {
      set(w, near, t.trailer, 6, 6);
      for (const l of w.loads.values()) if (l.status === "open" && l.origin === near && l.equipment === t.trailer) l.bookNow = 40;
      tick(w);
      expect(bestMarkets(w, c, t, t.trailer)[0]!.m.i).toBe(near);
      expect(markets(w, t.trailer, c, t)[near]!.rank).toBe(1);
    }
  }, 120_000);

  it("a truck on a job is read from where it is free, with no send; one with no driver can't be sent; no truck reads from home", async () => {
    const g = await TestGame.create(undefined, undefined, 81_103, GAME_RUN);
    const c = g.join("Busy Freight", "fleet", "DAL")!;
    const w = g.w;
    const t = w.trucksByCompany.get(c.id)![0]!;
    expect(sendWhy(w, t)).toBeNull();
    const l = [...w.loads.values()].find((x) => x.status === "open" && x.equipment === t.trailer && x.origin !== x.dest)!;
    const was = { status: t.status, loadId: t.loadId, targetHub: t.targetHub };
    t.status = "loaded";
    t.loadId = l.id;
    t.targetHub = l.dest;
    expect(sendWhy(w, t)).toBe("busy");
    expect(freeHub(w, t)).toBe(l.dest);
    tick(w);
    const picks = bestMarkets(w, c, t, t.trailer);
    for (const p of picks) expect(p.here ? 0 : hubMiles(w, l.dest, p.m.i)).toBeLessThanOrEqual(REACH_MI);
    Object.assign(t, was);
    const seat = t.driverId;
    t.driverId = 0;
    expect(sendWhy(w, t)).toBe("noDriver");
    expect(freeHub(w, t)).toBe(t.hub);
    t.driverId = seat;
    tick(w);
    const home = bestMarkets(w, c, undefined, "van");
    expect(home.every((p) => p.run === null)).toBe(true);
    expect(home.every((p) => p.here || hubMiles(w, c.homeHub, p.m.i) <= REACH_MI)).toBe(true);
  }, 120_000);
});

describe("the lens and the truck in view", () => {
  it("is on while Rates is open unless turned off there, and pinned on or off by its button elsewhere; it reads the truck in view's trailer", async () => {
    const g = await TestGame.create(undefined, undefined, 81_104, GAME_RUN);
    const c = g.join("View Freight", "fleet", "DAL")!;
    S.game = g as never;
    try {
      S.tab = "fleet";
      expect(lensOn()).toBe(false);
      S.tab = "rates";
      expect(lensOn()).toBe(true);
      toggleLens();
      expect(lensOn()).toBe(false);
      S.tab = "fleet";
      expect(lensOn()).toBe(false);
      S.tab = "rates";
      // Opened again, Rates shows it again.
      expect(lensOn()).toBe(true);
      S.tab = "money";
      toggleLens();
      expect(lensOn()).toBe(true);
      toggleLens();
      expect(lensOn()).toBe(false);
      const [a, b] = g.w.trucksByCompany.get(c.id)!;
      b!.trailer = "reefer";
      S.selTruck = a!.id;
      S.ratesEq = "flatbed";
      expect(marketEq()).toBe(a!.trailer);
      // A pick holds while the same truck is in view; another truck brings its own trailer.
      S.ratesEq = "flatbed";
      expect(marketEq()).toBe("flatbed");
      S.selTruck = b!.id;
      expect(marketEq()).toBe("reefer");
    } finally {
      S.game = null;
      S.selTruck = null;
      S.tab = "fleet";
    }
  }, 120_000);

  it("a tap on a name plate opens the city as its mark does, after your truck and its tag; the names keep clear of the lens's key", () => {
    const map = src("mapview.ts");
    const sel = map.slice(map.indexOf("function selectOnMap"), map.indexOf("function showHubTip"));
    expect(sel.indexOf("truckBoxes.find")).toBeGreaterThan(-1);
    expect(sel.indexOf("truckBoxes.find")).toBeLessThan(sel.indexOf("plateBoxes.find"));
    expect(sel.indexOf("plateBoxes.find")).toBeLessThan(sel.indexOf("pinAt(ev)"));
    expect(sel).toContain("const h = plate ?? nearestHub(x, y);");
    expect(map).toContain('wrap.querySelectorAll(".mapzoom, .mapfollow, .lenskey")');
    expect(map).toContain("plateBoxes.push({ i: l.i, box: l.box });");
    // The lens is drawn over the day and night and under the trucks, the names and the pin.
    const paint = map.slice(map.indexOf("function paintMap"));
    expect(paint.indexOf("drawLens(")).toBeGreaterThan(paint.indexOf("drawSky(ctx, sky, W, H)"));
    expect(paint.indexOf("drawLens(")).toBeLessThan(paint.indexOf("drawHubLabels(ctx"));
  });

  it("Rates opens on the three markets and the moves, keeps the whole table in a fold, and sends with the Truck card's two taps", () => {
    const r = src("ui", "panels", "Rates.tsx");
    const page = src("page.html");
    const panel = r.slice(r.indexOf("export function Rates()"));
    expect(panel.indexOf("<BestCard")).toBeLessThan(panel.indexOf("<MoversCard"));
    expect(panel.indexOf("<MoversCard")).toBeLessThan(panel.indexOf('<details class="fold cockfold ratesfold">'));
    expect(panel.indexOf('<details class="fold cockfold ratesfold">')).toBeLessThan(panel.indexOf('<table class="mini ratesmarkets">'));
    expect(r).toContain("<TwoTap t={t} x={{ ...runTap(w,");
    // The pay a day in the figures' font, where a 5 can't read as an S; the bands said once in plain words.
    expect(page).toContain(".mktbig { margin: 2px 0 0; font: 700 22px/1.15 var(--font-mono);");
    expect(r).toContain("hotIs: (q: number) => `Hot: the best ${q} cities for a day's pay right now.`");
    expect(r).toContain('act({ type: "reposition_truck", truckId: t.id, hubId: w.net.hubs[hub]!.id }, TRUCK.sentEmpty, "truck:sendEmpty")');
    expect(page).toContain(".deck .lenskey { right: calc(var(--deck-side) + 4px);");
  });
});

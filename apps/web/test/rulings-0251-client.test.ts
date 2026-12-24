import "./seed.js";
import { describe, expect, it } from "vitest";
import { dayOf, hubMiles, onTimeBy } from "@lanes/engine";
import { WINDOWS } from "../src/copy-windows.js";
import { MENUS } from "../src/copy-menus.js";
import { TestGame } from "../src/game.js";
import { atHomeMarket, homeMarketLine, homeNoDrive, whenAt } from "../src/windowsui.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * The director's three 0.25.1 rulings on the page (director-0250-rulings-2026-11-13.md): the late chips on "Deliver by"
 * (windows.oneDeadline), home is the home market (labor.homeAtOnce), and the due-home words with the dispatcher off
 * (labor.homeNeedsDispatcher). Each switch on and off.
 */
const WIN = { ...GAME_RUN, windows: { ...GAME_RUN.windows, enabled: true } };
const ON = { ...WIN, windows: { ...WIN.windows, oneDeadline: true }, labor: { ...WIN.labor, homeAtOnce: true, homeNeedsDispatcher: true } };
const OFF = { ...WIN, windows: { ...WIN.windows, oneDeadline: false }, labor: { ...WIN.labor, homeAtOnce: false, homeNeedsDispatcher: false } };

async function started(cfg: typeof ON) {
  const g = await TestGame.create(undefined, undefined, 41, cfg);
  const c = g.join("Home Freight", "oo", "CMH")!;
  return { g, w: g.w, c, t: g.w.trucksByCompany.get(c.id)![0]! };
}

describe("the 0.25.1 rulings on the page", () => {
  it("ruling 1: the late chips read \"Deliver by\" with the rule on, the old due time off", async () => {
    for (const [cfg, on] of [[ON, true], [OFF, false]] as const) {
      const { w } = await started(cfg);
      const l = [...w.loads.values()].find((x) => x.latestDeliveryT !== undefined)!;
      l.dueT = l.latestDeliveryT! - 3 * 24 * 60;
      expect(onTimeBy(w, l)).toBe(on ? l.latestDeliveryT : l.dueT);
    }
  }, 120_000);

  it("ruling 2: home is the market's radius; on days off there, the card names the place and the market", async () => {
    const { w, c, t } = await started(ON);
    // Page batch P20, item 8: the line as ruling 2 gave it (labor.homeRun.callOff off); with it on, the Home line says since
    // when and the days out as well, dispatcher-p20-page's.
    if (w.cfg.labor.homeRun) w.cfg = { ...w.cfg, labor: { ...w.cfg.labor, homeRun: { ...w.cfg.labor.homeRun, callOff: false } } };
    const near = w.net.hubs.findIndex((_, i) => i !== c.homeHub && hubMiles(w, i, c.homeHub) <= w.cfg.map.nearbyRadiusMi);
    const far = w.net.hubs.findIndex((_, i) => hubMiles(w, i, c.homeHub) > w.cfg.map.nearbyRadiusMi);
    expect(near).toBeGreaterThanOrEqual(0);
    t.hub = near;
    expect(atHomeMarket(w, c, t)).toBe(true);
    t.hub = far;
    expect(atHomeMarket(w, c, t)).toBe(false);
    t.hub = near;
    const d = w.staff[t.driverId - 1]!;
    d.drivenMinToday = 0;
    d.restDays = 0; // the days off's first day
    const day = dayOf(w.t, w.cfg);
    const D = w.cfg.time.gameMinutesPerDay;
    const ordered = c.orders.find((o) => o.kind === "homeTime")?.restDays ?? w.cfg.fatigue.resetDays;
    d.homeUntilDay = day + ordered;
    const who = d.owner ? "You're" : `${d.name} is`;
    // Page batch P18, item 8: the days off by the engine's clock, from 00:00 on the first to 00:00 after the last, and the
    // days left counted down by it (today counted), in place of "starting now" and the bare count.
    expect(homeMarketLine(w, c, t)).toBe(`${who} home (${w.net.places[t.place]!.name}, ${w.net.hubs[c.homeHub]!.name} market): ${ordered} days off, from ${whenAt(w, day * D)} to ${whenAt(w, (day + ordered) * D)}, ${ordered} days left.`);
    d.restDays = 2;
    d.homeUntilDay = day + 3;
    expect(homeMarketLine(w, c, t)).toBe(`${who} home (${w.net.places[t.place]!.name}, ${w.net.hubs[c.homeHub]!.name} market): ${ordered} days off, from ${whenAt(w, (day + 3 - ordered) * D)} to ${whenAt(w, (day + 3) * D)}, 3 days left.`);
    // Off: home is the home hub itself, and the old line stands.
    const off = await started(OFF);
    off.t.hub = near;
    expect(atHomeMarket(off.w, off.c, off.t)).toBe(false);
    expect(homeMarketLine(off.w, off.c, off.t)).toBeNull();
  }, 120_000);

  it("ruling 3: with the dispatcher off, the due-home words say nobody drives it home; with it on, or the rule off, not", async () => {
    const { w, c } = await started(ON);
    c.orders = c.orders.filter((o) => o.kind !== "bid");
    expect(homeNoDrive(w, c)).toBe(true);
    c.orders = [...c.orders, { kind: "bid", maxDeadheadMi: 300, price: { mode: "breakEvenPlus", pct: 0.1 } } as (typeof c.orders)[number]];
    expect(homeNoDrive(w, c)).toBe(false);
    const off = await started(OFF);
    off.c.orders = off.c.orders.filter((o) => o.kind !== "bid");
    expect(homeNoDrive(off.w, off.c)).toBe(false);
    expect(WINDOWS.homeDueNoDrive("Columbus", true)).toContain("Columbus");
  }, 120_000);
});

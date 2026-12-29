import "./seed.js";
import { describe, expect, it } from "vitest";
import { type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import { populate } from "@lanes/agents";
import { aroundTheClock, createWorld, dockRule, isRoundBoundary, openWindow, stepHour, type Load, type World } from "@lanes/engine";
import { liveWith, WAYS } from "../../../packages/engine/test/freight-ways.js";
import { FIXES } from "../src/copy-fixes.js";
import { cityName } from "../src/placewords.js";
import { dockShutLine } from "../src/windowsui.js";

/** The director's ruling 21 on the sheet (windows.fullOpenDay): one line when the pickup window spans days the dock is shut. */
const LIVE = liveWith(WAYS[0][1]);
const net = buildNetwork(hubs, LIVE);
const D = LIVE.time.gameMinutesPerDay;
const at = (day: number, hour: number) => day * D + hour * 60; // day 0 is a Monday

function vanAt(cfg: EconomyConfig, t: number): { w: World; l: Load } {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 18 });
  populate(w, { freeOwnerOperators: 0, fleets: 0, brokers: 4 });
  do stepHour(w);
  while (!isRoundBoundary(w.t, w.cfg));
  const van = [...w.loads.values()].find((l) => l.status === "open" && l.hot === 0 && dockRule(w, l) === "fcfs" && !aroundTheClock(w, l.originPlace))!;
  const l = { ...van };
  const was = w.t;
  w.t = t;
  openWindow(w, l, 0);
  w.t = was;
  return { w, l };
}

describe("the sheet's dock line (ruling 21)", () => {
  // The line names the dock by its city: a big city's section of it by the city alone (placewords.ts cityName).
  it.each(WAYS)("%s: ready Fri 18:00: shut Sat–Sun, loading Mon 07:00–19:00; none for a window inside the week, or with the rule off", (_, way) => {
    const LIVE = liveWith(way);
    const ON: EconomyConfig = { ...LIVE, windows: { ...LIVE.windows, fullOpenDay: true } };
    const fri = vanAt(ON, at(4, 18));
    const town = cityName(fri.w.net, fri.l.originPlace);
    expect(dockShutLine(fri.w, fri.l)).toBe(FIXES.dockShut(town, "Sat–Sun", "Mon", "07:00", "19:00"));
    expect(FIXES.dockShut("Xenia", "Sat–Sun", "Mon", "07:00", "19:00")).toBe("Xenia's dock is closed Sat–Sun. You can load Mon 07:00–19:00.");
    expect(dockShutLine(vanAt(ON, at(2, 8)).w, vanAt(ON, at(2, 8)).l)).toBeNull();
    // §24, ready Fri 08:00: Friday's hours load it, so the window is clipped where the dock shuts.
    const morning = vanAt(ON, at(4, 8));
    expect(morning.l.latestPickupT).toBe(at(4, 19));
    expect(dockShutLine(morning.w, morning.l)).toBe(FIXES.dockShuts(town, "Fri 19:00", "Mon 07:00"));
    expect(FIXES.dockShuts("Xenia", "Fri 19:00", "Mon 07:00")).toBe("Xenia's dock is closed from Fri 19:00 until Mon 07:00.");
    const off = vanAt({ ...LIVE, windows: { ...LIVE.windows, fullOpenDay: false } }, at(4, 18)); // off by its own key, whatever live holds
    expect(dockShutLine(off.w, off.l)).toBeNull();
  }, 120_000);
});

describe("the sheet's dock line under §28 (windows.fullOpenDay \"move\")", () => {
  it.each(WAYS)("%s: a moved load says it's ready at the opening; a close in shut hours names the stretch; a mid-week close has none", (_, way) => {
    const LIVE = liveWith(way);
    const MOVE: EconomyConfig = { ...LIVE, windows: { ...LIVE.windows, fullOpenDay: "move" } };
    const fri = vanAt(MOVE, at(4, 18));
    const town = cityName(fri.w.net, fri.l.originPlace);
    expect(fri.l.windowShift).toBe("move");
    expect(dockShutLine(fri.w, fri.l)).toBe(FIXES.dockShutsReady(town, "Fri 19:00", "Mon 07:00"));
    expect(FIXES.dockShutsReady("Xenia", "Fri 19:00", "Mon 07:00")).toBe("Xenia's dock is closed Fri 19:00 to Mon 07:00. Ready Mon 07:00.");
    const morning = vanAt(MOVE, at(4, 8)); // closes Sun 08:00, in the weekend's shut stretch
    expect(morning.l.windowShift).toBeUndefined();
    expect(dockShutLine(morning.w, morning.l)).toBe(FIXES.dockShuts(town, "Fri 19:00", "Mon 07:00"));
    const mid = vanAt(MOVE, at(2, 8)); // closes Fri 08:00, open
    expect(dockShutLine(mid.w, mid.l)).toBeNull();
  }, 120_000);
});

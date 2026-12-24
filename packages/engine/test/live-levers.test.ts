import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, LIVE_LEVERS, withLiveLevers, type EconomyConfig } from "@lanes/config";

/**
 * The live levers (live.ts) are set by path (applyLevers). A lever that names a switch's object, not its `enabled`,
 * replaces the object with the bare value: the switch then reads undefined, off, with nothing thrown. 0.25.3's
 * switch-on had two ("labor.busHome" and "labor.dueHomePlan"), and the bus and §5 stayed off.
 */
const isObject = (x: unknown): boolean => typeof x === "object" && x !== null && !Array.isArray(x);
const at = (root: unknown, path: string): unknown => path.split(".").reduce<unknown>((node, k) => (node as Record<string, unknown>)[k], root);

describe("the live levers", () => {
  it("each sets a value, never replacing an object with a bare one", () => {
    const replaced = Object.entries(LIVE_LEVERS).filter(([path, value]) => isObject(at(economyConfig, path)) && !isObject(value));
    expect(replaced.map(([path]) => path)).toEqual([]);
  });

  it("the check catches a switch named by its object", () => {
    const cfg = applyLevers(economyConfig, { "labor.busHome": true });
    expect((cfg.labor.busHome as unknown as { enabled?: boolean }).enabled).toBeUndefined();
    expect(applyLevers(economyConfig, { "labor.busHome.enabled": true }).labor.busHome?.enabled).toBe(true);
  });
});

describe("population.humansOnly.standInNoLoadClock goes with dispatcher.limits.noLoadClockStopsAtTake", () => {
  /** A config with the stand-ins' no-load clock on and the clock's stop at the take off. */
  const unpaired = (cfg: EconomyConfig): boolean => cfg.population.humansOnly.standInNoLoadClock === true && cfg.dispatcher.limits.noLoadClockStopsAtTake !== true;

  it("neither the base config nor the live levers have the first on with the second off", () => {
    expect(unpaired(economyConfig)).toBe(false);
    expect(unpaired(withLiveLevers())).toBe(false);
    const lever = (path: string) => (path in LIVE_LEVERS ? LIVE_LEVERS[path] : at(economyConfig, path));
    expect(lever("population.humansOnly.standInNoLoadClock") === true && lever("dispatcher.limits.noLoadClockStopsAtTake") !== true).toBe(false);
  });

  it("the check catches the first on alone", () => {
    expect(unpaired(applyLevers(economyConfig, { "population.humansOnly.standInNoLoadClock": true }))).toBe(true);
    expect(unpaired(applyLevers(economyConfig, { "population.humansOnly.standInNoLoadClock": true, "dispatcher.limits.noLoadClockStopsAtTake": true }))).toBe(false);
  });
});

describe("the dispatcher's live set", () => {
  it("with the limits live, the reposition test, the reach, the best win, the rent credit, the scan from the truck and road miles are live too; the run's cash share at most 0.2; the reach capped in miles; the first empty miles inside the cap", () => {
    const cfg = withLiveLevers();
    const lim = cfg.dispatcher.limits;
    expect(lim.enabled).toBe(true);
    expect(lim.repositionPays).toBe(true);
    expect(lim.bestWin).toBe(true);
    expect(lim.reach.enabled).toBe(true);
    expect(lim.rentCredit.enabled).toBe(true);
    expect(cfg.board.scanFromTruck).toBe(true);
    expect(cfg.board.roadMilesHuman).toBe(true);
    expect(lim.emptyRun.cashShare).not.toBeNull();
    expect(lim.emptyRun.cashShare!).toBeLessThanOrEqual(0.2);
    expect(typeof lim.reach.capMi).toBe("number");
    expect(lim.defaultEmptyMi).toBeLessThanOrEqual(lim.reach.capMi!);
  });
});

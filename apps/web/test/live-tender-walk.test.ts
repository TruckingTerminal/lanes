import "./seed.js";
import { describe, expect, it } from "vitest";
import { economyConfig, gameRunConfig, LIVE_LEVERS, withLiveLevers } from "@lanes/config";
import { companyAccount, dayOf, feeCeased, type Company, type Load } from "@lanes/engine";
import { GAME_CONFIG, TestGame } from "../src/game.js";

/**
 * brokerage.tenderWalk under the live levers, no lever changed: a load a person's brokerage posted, in a world played hour
 * by hour, is raised as its pickup nears where its ceiling is at least 85% of what the shipper's own load would pay, and
 * isn't where it misses that (engine windows.ts walkTender).
 */
describe("the walk of a brokered load's pay, as the live levers have it", () => {
  it("is on in a test world, by its own three levers, and off in a world of the game's companies", () => {
    const on = { enabled: true, overOwn: null, minPassOn: 0.85 };
    expect(Object.fromEntries(Object.entries(LIVE_LEVERS).filter(([path]) => path.startsWith("brokerage.tenderWalk")))).toEqual({
      "brokerage.tenderWalk.enabled": true,
      "brokerage.tenderWalk.overOwn": null,
      "brokerage.tenderWalk.minPassOn": 0.85,
    });
    expect(withLiveLevers().brokerage.tenderWalk).toEqual(on);
    expect(GAME_CONFIG.brokerage.tenderWalk).toEqual(on);
    expect(gameRunConfig().brokerage.tenderWalk).toEqual(economyConfig.brokerage.tenderWalk);
    expect(gameRunConfig().brokerage.tenderWalk!.enabled).toBe(false);
  });

  it("played: a posted load whose ceiling passes the line is raised a tenth a round, one that misses it never is, and Book now climbs on both", async () => {
    const g = await TestGame.create(undefined, undefined, 12_30, GAME_CONFIG);
    const w = g.w;
    const c = g.join("Line Freight", "fleet", "DAL")!;
    w.ladder!.brokerage = dayOf(w.t, w.cfg);
    w.ledger.post(w.t, "faucet:test", companyAccount(c.id), 200_000, "test");
    expect(g.act({ type: "form_brokerage", name: "Line Logistics", capitalFd: w.cfg.token.staking.roles.broker + w.cfg.permits.brokerLicenseRenewalFd + 40_000 }, "carrier")).toEqual({ ok: true });
    const b = g.brokerage!;
    b.vetting = 0;
    b.orders = [{ kind: "broker", marginPct: 0.45, maxOpenLoads: 40 }] as Company["orders"];

    type Posted = { l: Load; passes: boolean; ship: number; ceiling: number; open: number; steps: number; climbed: boolean };
    const posted = new Map<number, Posted>();
    for (let hour = 0; hour < 24 * 14; hour++) {
      for (const l of [...w.loads.values()].filter((x) => x.hold?.brokerId === b.id)) {
        // 2% over the line and 2% under it, in turn. The lane's floor and the margin the tender was drawn at stand as they are.
        const passes = [...posted.values()].filter((p) => p.passes).length <= posted.size / 2;
        const marginPct = 1 - (0.85 * l.spotShipperRate * (passes ? 1.02 : 0.98)) / l.shipperRate;
        if (marginPct < 0 || !g.act({ type: "post_tender", loadId: l.id, marginPct }, "brokerage").ok) continue;
        expect(l.ceiling >= 0.85 * l.spotShipperRate).toBe(passes);
        posted.set(l.id, { l, passes, ship: l.shipperRate, ceiling: l.ceiling, open: l.bookNow, steps: 0, climbed: false });
      }
      g.stepHour();
      for (const p of posted.values()) {
        const { l } = p;
        if (w.loads.get(l.id) !== l || l.status !== "open") continue;
        p.steps = l.urgentSteps ?? 0;
        const up = p.passes ? 1.1 ** p.steps : 1;
        expect(l.shipperRate).toBeCloseTo(p.ship * up, 9);
        expect(l.ceiling).toBeCloseTo(p.ceiling * up, 9);
        expect(l.tenderedAt).toBe(p.passes && p.steps > 0 ? p.ship : undefined);
        expect(l.bookNow).toBeGreaterThanOrEqual(p.open - 1e-9);
        if (l.bookNow > p.open + 0.005) p.climbed = true;
      }
    }
    expect(feeCeased(w, b)).toBe(false);
    for (const passes of [true, false]) {
      const walked = [...posted.values()].filter((p) => p.passes === passes && p.steps > 0);
      expect(walked.length).toBeGreaterThan(10);
      expect(walked.filter((p) => p.climbed).length).toBeGreaterThan(5);
    }
  }, 300_000);
});

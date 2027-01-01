import "./seed.js";
import { describe, expect, it } from "vitest";
import { brokerBooks, companyAccount, fallOffShareOf, postedBondFd } from "@lanes/engine";
import { TestGame } from "../src/game.js";
import { deskHaulers, deskMoney, deskResults, deskToday, fallOffOf, spreadOf, ticketOf } from "../src/brokerdesk.js";
import { clearsNearSource } from "../src/board.js";
import { DESK } from "../src/copy-broker.js";
import { BROKERAGE_BOTH, GAME_RUN } from "./gamerun.js";

/** Flips `brokerage.enabled` for one test (the config is read-only to the game; tests may vary it). */
async function withBrokerage<T>(fn: () => Promise<T>): Promise<T> {
  const k = BROKERAGE_BOTH;
  const was = k.enabled;
  k.enabled = true;
  try {
    return await fn();
  } finally {
    k.enabled = was;
  }
}

describe("the broker's desk (brokerdesk.ts)", () => {
  it("counts each load once as covered at the engine's spread, keeps lost loads at the fall-off charge, and reads the money as the engine does", () =>
    withBrokerage(async () => {
      const g = await TestGame.create(undefined, undefined, 41, GAME_RUN);
      const c = g.join("Desk Freight", "fleet", "DAL")!;
      if (g.w.ladder) g.w.ladder.brokerage = Math.floor(g.w.t / g.w.cfg.time.gameMinutesPerDay);
      g.w.ledger.post(g.w.t, "faucet:test", companyAccount(c.id), 120_000, "test");
      const capital = g.w.cfg.token.staking.roles.broker + g.w.cfg.permits.brokerLicenseRenewalFd + 15_000;
      expect(g.act({ type: "form_brokerage", name: "Desk Logistics", capitalFd: capital }, "carrier")).toEqual({ ok: true });
      const b = g.brokerage!;
      // The spread of every load the hook saw covered, as the engine left it on the load.
      const atCover = new Map<number, number>();
      for (let h = 0; h < 24 * 10; h++) {
        g.stepHour();
        for (const l of g.w.loads.values()) if (l.brokerId === b.id && l.status !== "open" && !atCover.has(l.id)) atCover.set(l.id, spreadOf(g.w, l).fd);
      }
      const results = deskResults(g.w, b);
      const covered = results.filter((r) => r.kind === "covered");
      expect(covered.length).toBeGreaterThan(0);
      // Once each, at the spread the load carried when it was first seen covered.
      expect(new Set(covered.map((r) => r.loadId)).size).toBe(covered.length);
      for (const r of covered) if (atCover.has(r.loadId)) expect(r.fd).toBeCloseTo(atCover.get(r.loadId)!, 6);
      // A lost load is never still in the world, and costs the fall-off share of what its shipper paid.
      for (const r of results.filter((x) => x.kind === "lost")) {
        expect(g.w.loads.has(r.loadId)).toBe(false);
        expect(r.fd).toBeLessThan(0);
      }
      // Today: the day's results, summed.
      const day = Math.floor(g.w.t / g.w.cfg.time.gameMinutesPerDay) * g.w.cfg.time.gameMinutesPerDay;
      const todays = results.filter((r) => r.t >= day);
      expect(deskToday(g.w, b).fd).toBeCloseTo(todays.reduce((s, r) => s + (r.undone ? 0 : r.fd), 0), 6);
      // The money: the bond's room is apCapBlock's (the bond less what is owed and posted).
      const m = deskMoney(g.w, b);
      const book = brokerBooks(g.w).get(b.id);
      expect(m.toCarriersFd).toBeCloseTo(book?.apFd ?? 0, 6);
      expect(m.roomFd).toBeCloseTo(postedBondFd(b) - (book?.apFd ?? 0) - (book?.postedFd ?? 0), 6);
      // Every carrier on a covered load is on the call list.
      const ids = new Set(deskHaulers(g.w, b).map((h) => h.id));
      for (const r of covered) if (r.carrierId) expect(ids.has(r.carrierId)).toBe(true);
      // A ticket's figures are the board's: clears near, the posting and the fall-off share.
      const open = [...g.w.loads.values()].find((l) => l.brokerId === b.id && l.status === "open");
      if (open) {
        const t = ticketOf(g.w, open);
        expect(t.askPerMi).toBe(clearsNearSource(g.w, open).rate);
        expect(t.postPerMi).toBe(open.ceiling);
        expect(t.fd).toBeCloseTo(open.shipperRate * open.miles * (1 - g.w.cfg.board.posterFeePct) - open.ceiling * open.miles, 6);
        expect(fallOffOf(g.w, open)).toBeCloseTo(fallOffShareOf(g.w, open, false) * open.shipperRate * open.miles, 6); // the city's charge since 2026-12-30
      }
    }), 240_000);

  it("its words read as a sentence for a count of one", () => {
    expect(DESK.near(1)).toBe("1 truck free near the pickup");
    expect(DESK.near(0)).toBe("No truck free near the pickup");
    expect(DESK.todayCount(1, 0)).toBe("1 covered today");
    expect(DESK.loadsForYou(1)).toBe("1 for you");
  });
});

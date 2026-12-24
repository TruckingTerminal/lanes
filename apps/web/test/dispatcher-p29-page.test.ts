import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { companyAccount, depositCredit, depositReserve, exitAccount, offerLease, reserveHeldFd, stakeAccount, stakeFd, takeLease, trailerValue, truckValue, unstakeFd, withdrawReserve, type Company, type Truck, type World } from "@lanes/engine";
import { netWorthFd } from "../src/finance.js";
import { TestGame } from "../src/game.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P29: the Company card's net worth (finance.ts netWorthFd). A tractor leased in from another company counts
 * for its owner, not the lessee; the Reserve and the stake with its exit queue count as the company's FD.
 */
const here = dirname(fileURLToPath(import.meta.url));
const src = (...p: string[]): string => readFileSync(join(here, "..", "src", ...p), "utf8");

/** The card's figure before P29: cash, every truck in the fleet at its value, and the lease deposit. */
const cardBefore = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id)) + w.trucksByCompany.get(c.id)!.reduce((s, t) => s + truckValue(w, t), 0) + depositCredit(w, c);

const hooked = (w: World, t: Truck): number => (t.trailerId ? trailerValue(w, w.trailers[t.trailerId - 1]!) : 0);

async function newcomer(cashFd = 0): Promise<{ w: World; c: Company }> {
  const g = await TestGame.create(undefined, undefined, 2912, GAME_RUN);
  const c = g.join("Net Worth Freight", "oo", "LAX")!;
  if (cashFd) g.w.ledger.post(g.w.t, "faucet:test", companyAccount(c.id), cashFd, "test");
  return { w: g.w, c };
}

describe("page batch P29: the Company card's net worth", () => {
  it("the card reads netWorthFd", () => {
    const card = src("ui", "panels", "Company.tsx");
    expect(card).toContain("<Num>{fd(netWorthFd(w, c))} FD");
    expect(card).not.toContain("truckValue(");
  });

  it("a plain newcomer's figure is what it was before, the NPC-leased rig valued at nothing as before", async () => {
    const { w, c } = await newcomer();
    const npc = w.trucksByCompany.get(c.id)!.find((t) => t.lease === "npc")!;
    expect(npc).toBeDefined();
    expect(truckValue(w, npc)).toBe(0); // marketValue: a truck not owned has no value
    expect(netWorthFd(w, c)).toBeCloseTo(cardBefore(w, c), 6);
  }, 120_000);

  it("a tractor leased in from another company counts for its owner, not the lessee", async () => {
    const { w, c } = await newcomer(60_000);
    expect(stakeFd(w, c, 40_000)).toBeNull(); // room in the truck cap for a second truck
    const lessor = w.companies.find((x) => x.id !== c.id && x.role === "carrier" && x.liquidatingSince === null && w.trucksByCompany.get(x.id)!.some((t) => t.lease === "owned" && t.status === "idle"))!;
    const truck = w.trucksByCompany.get(lessor.id)!.find((t) => t.lease === "owned" && t.status === "idle")!;
    expect(offerLease(w, lessor, truck, 900, 2)).toBeNull();
    const lessorBefore = netWorthFd(w, lessor);
    const lesseeBefore = netWorthFd(w, c);
    expect(takeLease(w, c, w.leaseOffers.at(-1)!)).toBeNull();
    expect(truck.companyId).toBe(c.id);
    expect(truck.lessorId).toBe(lessor.id);
    const tractor = truckValue(w, truck) - hooked(w, truck);
    expect(tractor).toBeGreaterThan(1_000);
    // The lessee: its trailer behind the tractor counts, the tractor does not.
    expect(netWorthFd(w, c)).toBeCloseTo(lesseeBefore + hooked(w, truck), 6);
    expect(cardBefore(w, c) - netWorthFd(w, c)).toBeCloseTo(tractor - w.ledger.balance(stakeAccount(c.id)), 6);
    // The owner keeps the tractor while it is leased out.
    expect(netWorthFd(w, lessor)).toBeCloseTo(lessorBefore, 6);
    expect(netWorthFd(w, lessor) - cardBefore(w, lessor)).toBeCloseTo(tractor + reserveHeldFd(w, lessor.id) + w.ledger.balance(stakeAccount(lessor.id)) + w.ledger.balance(exitAccount(lessor.id)), 6);
  }, 120_000);

  it("a deposit into the Reserve, and a withdrawal settling out of it, leave the figure unchanged", async () => {
    const { w, c } = await newcomer(10_000);
    const before = netWorthFd(w, c);
    expect(depositReserve(w, c, 6_000)).toBeNull();
    expect(netWorthFd(w, c)).toBeCloseTo(before, 6);
    expect(withdrawReserve(w, c, 2_500)).toBeNull();
    expect(netWorthFd(w, c)).toBeCloseTo(before, 6);
  }, 120_000);

  it("staking leaves the figure unchanged, and so does a queued unstake", async () => {
    const { w, c } = await newcomer(10_000);
    const before = netWorthFd(w, c);
    expect(stakeFd(w, c, 5_000)).toBeNull();
    expect(netWorthFd(w, c)).toBeCloseTo(before, 6);
    expect(unstakeFd(w, c, 2_000, false)).toBeNull();
    expect(w.ledger.balance(exitAccount(c.id))).toBeCloseTo(2_000, 6);
    expect(netWorthFd(w, c)).toBeCloseTo(before, 6);
  }, 120_000);
});

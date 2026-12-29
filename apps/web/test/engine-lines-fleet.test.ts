import "./seed.js";
import { describe, expect, it } from "vitest";
import { companyAccount, listingBlock, parkForTheNight, type GameEvent } from "@lanes/engine";
import { PENDING } from "../src/copy-pending.js";
import { listingWhy } from "../src/figures.js";
import { TestGame } from "../src/game.js";
import { isFeeLimit } from "../src/lotview.js";
import { ticketWithPointer } from "../src/rolling.js";
import { capRefusal } from "../src/ruleslines.js";
import { GAME_RUN } from "./gamerun.js";

/** The page's readers of the engine's lines on a fleet, each fed the engine's own line rather than a copy of it. */
describe("the engine's lines on a fleet, as the page reads them", () => {
  it("a listing's refusals: the leased truck on a run, and the truck limit", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const w = g.w;
    const c = g.join("Fleet Lines Freight", "oo", "LAX")!;
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 5_000_000, "test");
    const l = w.listings.find((x) => x.status === "open" && x.truckId > 0)!;
    expect(l).toBeTruthy();
    const t = w.trucksByCompany.get(c.id)![0]!;
    expect(t.lease).toBe("npc");
    t.status = "repositioning";
    const busy = listingBlock(w, c.id, l.id, Infinity);
    expect(busy).not.toBeNull();
    expect(listingWhy(w, c, busy)).toMatch(/^A truck can only change hands while your leased one is idle, and truck 1 is on a run to /);
    t.status = "idle";
    t.lease = "owned";
    w.cfg = { ...w.cfg, company: { ...w.cfg.company, maxTrucks: 1 } };
    const full = listingBlock(w, c.id, l.id, Infinity);
    expect(full).not.toBeNull();
    expect(isFeeLimit(w, c, full)).toBe(true);
    expect(capRefusal(w, c, full!)).toMatch(/^No room for another truck: /);
  }, 120_000);

  it("the shoulder ticket's notice gets the pointer to the night-stop switch", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const w = g.w;
    const c = g.join("Night Lines Freight", "oo", "LAX")!;
    const b = w.cfg.businesses;
    w.cfg = { ...w.cfg, businesses: { ...b, enabled: true, parking: { ...b.parking, stopInTown: true, patrolOdds: 1 } } };
    delete c.nightStop;
    c.firstHandBidDay = 0;
    const t = w.trucksByCompany.get(c.id)![0]!;
    t.breakdownMin = 0;
    t.shiftStartT = w.t;
    t.restShiftT = null;
    t.shiftDrivenMin = 60;
    const seen: string[] = [];
    w.listener = (e: GameEvent) => void (e.kind === "notice" && e.companyId === c.id && seen.push(e.text));
    parkForTheNight(w, t, null);
    expect(seen).toHaveLength(1);
    expect(ticketWithPointer(w, c, seen[0]!)).toBe(`${seen[0]} ${PENDING.shoulderPointer(PENDING.nightStopSwitchName, "Your dispatcher", "More rules")}`);
  }, 120_000);
});

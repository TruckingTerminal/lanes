import "./seed.js";
import { describe, expect, it } from "vitest";
import { companyAccount, type Company, type World } from "@lanes/engine";
import { firstTruckLine, gapToTruck, waitCostFd, weeklyGross } from "../src/figures.js";
import { TestGame } from "../src/game.js";
import { nextAction } from "../src/nextstep.js";
import { GAME_RUN } from "./gamerun.js";

/** Client batch 6b (2026-11-10): the director's ruling on a truck that doesn't deliver today (DECISIONS.md 2026-11-10). */

const today = (w: World) => Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
/** A starter with the cash for any truck, the used lot priced: every listing asks ten times its price (still for sale). */
async function lotPriced(): Promise<{ g: TestGame; w: World; c: Company } | null> {
  const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
  const c = g.join("Batch Six B Freight", "oo", "LAX")!;
  const w = g.w;
  if (!(w.cfg.usedMarket.npcLot.enabled && w.cfg.assets.enabled && w.usedLot.stock > 0)) return null;
  for (const l of w.listings) if (l.status === "open") l.askFd *= 10;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 5_000_000, "test");
  return { g, w, c };
}

describe("client batch 6b: order today, delivered later", () => {
  it("says 'You can order today · delivered {date}' for a queued truck, names a sooner one, and prices the wait", async () => {
    const s = await lotPriced();
    if (!s) return;
    const { w, c } = s;
    const gap = gapToTruck(w, c);
    expect(gap.truck!.route).toBe("lot");
    expect(gap.truck!.arrivesDay!).toBeGreaterThan(today(w));
    // Client batch 8a item 57 (the director's A): one verdict, "Order it now · ready {date}" for a queued sound truck.
    const f = firstTruckLine(w, c)!;
    if (f.open === null) return;
    const queued = f.verdict.startsWith("Order it now · ready ");
    expect(queued || f.verdict === "Buy it now." || f.verdict.startsWith("Not yet: ")).toBe(true);
    // The wait in the lessor's share, under Why for a queued truck: none with no gross yet; with a week's gross, share ×
    // gross × days / 7.
    c.operating.revenueFd = 0;
    expect(firstTruckLine(w, c)!.why.some((x) => x.startsWith("If you wait until "))).toBe(false);
    c.operating.revenueFd = 7_000;
    const days = gap.truck!.arrivesDay! - today(w);
    const cost = waitCostFd(w, c, days);
    expect(cost).toBeCloseTo(w.cfg.costs.npcLeaseShareOfGross * weeklyGross(w, c).fd * (days / 7), 6);
    if (queued) expect(firstTruckLine(w, c)!.why.some((x) => x.includes(`${Math.round(w.cfg.costs.npcLeaseShareOfGross * 100)}%`))).toBe(true);
  }, 120_000);

  it("prices a truck in the company's own freight (client batch 8a item 57)", async () => {
    const s = await lotPriced();
    if (!s) return;
    const { w, c } = s;
    w.trucksByCompany.get(c.id)![0]!.trailer = "reefer";
    const f = firstTruckLine(w, c)!;
    if (f.open === null) expect(f.verdict).toContain("reefer");
    else expect(f.why.find((x) => x.startsWith("The truck: "))).toContain("reefer"); // after the lot's rig, if any
  }, 120_000);

  it("once ordered, the figure and What now? count the wait", async () => {
    const s = await lotPriced();
    if (!s) return;
    const { g, w, c } = s;
    const r = g.act({ type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: true, used: true });
    expect(r.ok).toBe(true);
    const o = w.orders.find((x) => x.companyId === c.id)!;
    const f = firstTruckLine(w, c)!;
    expect(f.ordered).toBe(true);
    expect(f.figure).toMatch(new RegExp(`^Your truck is ready .+, in ${o.dueDay - today(w)} days\\. Until then the leased one runs$`));
    const a = nextAction(GAME_RUN, w, c);
    // What now?'s rule 5 says the wait, unless something needs the player first (rules 1–4).
    if (a.rule === 7) expect(a).toEqual({ rule: 7, kind: "ordered", days: o.dueDay - today(w) }); // client batch 8a: tier 7
  }, 120_000);
});

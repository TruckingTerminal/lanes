import { expect } from "vitest";
import { hubs } from "@lanes/data";
import { applyAction, askOf, companyAccount, payFloor, poolOf, type Company, type Truck } from "@lanes/engine";
import { joinCompany, PLAYER_DISPATCHER_ORDERS } from "../src/game.js";
import { hearRecords } from "../src/hear.js";
import { feesWorld } from "./fees-a-world.js";
import { cashTo, PRO_ON, type FeesWorld } from "./pro-world.js";

const DAY = 1440;
const ok = (r: { ok: boolean; reason?: string }): void => expect(r.ok ? "" : r.reason).toBe("");

/**
 * A company that hauled for some weeks and then stopped, its books still full: one truck sold to another person's company,
 * one out on lease to it for four weeks at least, a third bought on a loan and parked, invoices open, a week of the fee paid
 * ahead, and Reserve money on its way back. Nothing of it runs a load any more, so what its books say is what it has coming.
 */
export interface QuietWorld extends FeesWorld {
  buyer: Company;
  sold: Truck;
  out: Truck;
  bought: Truck;
}
export async function quietWorld(seed = 7_462): Promise<QuietWorld> {
  const x = feesWorld(PRO_ON, seed, 24, "fleet");
  const { g, w, c } = x;
  g.onEvent((e) => hearRecords(w, e));
  c.firstHandBidDay = 0;
  cashTo(w, c, 600_000);
  const [sold, out] = w.trucksByCompany.get(c.id)! as [Truck, Truck];
  const s = poolOf(w, "driver")[0]!;
  ok(g.act({ type: "offer_staff", staffId: s.id, pay: Math.max(askOf(w, c, s), payFloor(w, s)) * 1.1, truckId: out.id }));
  ok(g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS }));
  ok(g.act({ type: "pay_fee", in: "fd", file: true }));
  ok(g.act({ type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false, used: true, finance: true }));
  for (let hour = 0; hour < 24 * 20; hour++) g.stepHour();
  const bought = w.trucksByCompany.get(c.id)!.find((t) => t !== sold && t !== out)!;
  expect(bought).toBeDefined();
  // No more loads. The first truck at a city a company can start in, with the day's midnight still hours off.
  ok(g.act({ type: "set_standing_orders", orders: [] }));
  const here = (): boolean => sold.status === "idle" && out.status === "idle" && hubs.some((q) => q.id === w.net.hubs[sold.hub]!.id && q.isStarter) && w.t % DAY < 16 * 60;
  for (let hour = 0; hour < 24 * 30 && !here(); hour++) {
    if (sold.status === "idle" && sold.driverId) g.act({ type: "reposition_truck", truckId: sold.id, hubId: "LAX" });
    g.stepHour();
  }
  expect(here()).toBe(true);
  const buyer = joinCompany(w, "other", "Rival Haulage", w.net.hubs[sold.hub]!.id, "oo")!;
  cashTo(w, buyer, 600_000);
  g.stepHour();
  ok(g.act({ type: "list_truck", truckId: sold.id, askFd: 30_000, floorFd: 30_000, stepFd: 100 }));
  ok(applyAction(w, buyer.id, { type: "buy_listing", listingId: w.listings.find((l) => l.truckId === sold.id && l.status === "open")!.id }));
  expect(sold.companyId).toBe(buyer.id);
  const until = (f: () => { ok: boolean; reason?: string }): void => {
    let r = f();
    for (let hour = 0; hour < 24 * 20 && !r.ok; hour++) (g.stepHour(), (r = f()));
    ok(r);
  };
  until(() => g.act({ type: "offer_lease", truckId: out.id, weeklyFd: 200, minWeeks: 4 }));
  until(() => applyAction(w, buyer.id, { type: "take_lease", offerId: w.leaseOffers.find((o) => o.truckId === out.id && o.status === "open")!.id }));
  expect([out.companyId, out.lessorId]).toEqual([buyer.id, c.id]);
  if (bought.status === "idle") until(() => g.act({ type: "park_truck", truckId: bought.id }));
  ok(g.act({ type: "pay_fee", in: "fd", prepayWeeks: 1 }));
  ok(g.act({ type: "reserve_deposit", fd: 5_000 }));
  ok(g.act({ type: "reserve_withdraw", fd: 3_000 }));
  return { ...x, buyer, sold, out, bought };
}

export interface Posted {
  /** The day whose end it was posted at, or null for one inside a day. */
  night: number | null;
  ref: string;
  to: string;
  fd: number;
}
/** Every posting in and out of a company's cash from here on, in over 0. */
export function watchCash({ w, c }: FeesWorld): { posts: Posted[]; stop: () => void } {
  const led = w.ledger as unknown as { post: (...a: unknown[]) => unknown };
  const own = Object.getOwnPropertyDescriptor(led, "post");
  const real = led.post.bind(w.ledger);
  const posts: Posted[] = [];
  const acct = companyAccount(c.id);
  led.post = (...a: unknown[]) => {
    const [t, from, to, fd, ref] = a as [number, string, string, number, string];
    if (from === acct || to === acct) posts.push({ night: t % DAY === 0 ? t / DAY - 1 : null, ref: String(ref), to, fd: to === acct ? fd : -fd });
    return real(...a);
  };
  return { posts, stop: () => (own ? Object.defineProperty(led, "post", own) : void delete (led as { post?: unknown }).post) };
}

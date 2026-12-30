import "./seed.js";
import { describe, expect, it } from "vitest";
import { companyAccount } from "@lanes/engine";
import { cashPath, downWords, firstTruckLine, paidOnDelivery } from "../src/figures.js";
import { monthOfCosts } from "../src/finance.js";
import { helpTopics } from "../src/helptopics.js";
import { goalGap, goalMove, goalMoveLine, nextGoal, truckChoices } from "../src/nexttruck.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { THEIR_WORDS, WORDS } from "../src/radio.js";
import { RANKS } from "../src/ui/panels/Ranks.js";
import { GAME_RUN } from "./gamerun.js";

/** One figure for what a truck takes in cash today, read the same by Money, the Dealer, the first-truck line and the gap. */
describe("the next truck's figure", () => {
  const start = async (seed = 12345) => {
    const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
    const c = g.join("Goal Figure Freight", "oo", "DAL")!;
    g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS });
    return { g, c };
  };

  it("adds up its parts, holds no cushion, and is the one every screen reads", async () => {
    const { g, c } = await start();
    for (let h = 0; h < 24 * 10; h++) g.stepHour();
    const w = g.w;
    const goal = nextGoal(w, c, null).goal!;
    expect(goal.need).toBeDefined();
    const tn = goal.need!;
    expect(tn.parts.reduce((s, p) => s + p[1], 0)).toBeCloseTo(tn.grossFd, 1); // the total in whole cents, as the ledger posts each part
    expect(tn.needFd).toBeCloseTo(Math.max(0, tn.grossFd - tn.depositFd), 6);
    // The cushion is advice beside the figure, not in it.
    expect(tn.parts.some(([k]) => /cost|cushion|kept back/i.test(k))).toBe(false);
    expect(goal.ofFd).toBeCloseTo(tn.grossFd, 6);
    const cash = Math.max(0, w.ledger.balance(companyAccount(c.id)));
    expect(goal.haveFd).toBeCloseTo(cash + tn.depositFd, 6);
    // On a loan, what it takes now is the loan's cash at signing, before what's held.
    if (tn.plan.loan && !tn.cashOnly) expect(tn.grossFd).toBeCloseTo(tn.plan.loan.down + tn.plan.loan.stake + tn.plan.tax + tn.newTaxFd, 1);
    // The first-truck line and the gap price this same truck, in whole FD.
    const f = firstTruckLine(w, c);
    if (f && !f.ordered && Number.isFinite(f.needFd)) expect(f.needFd).toBeCloseTo(tn.needFd, 6);
    const gap = goalGap(w, c)!;
    expect(gap.goal.key).toBe(truckChoices(w, c).pick!.key);
    expect(gap.gapFd).toBeCloseTo(Math.max(0, gap.goal.need!.needFd - cash), 6);
  }, 120_000);

  it("names the down payment's parts", () => {
    expect(downWords(0.24, { credit: 0.14, age: 0, miles: 0, newBusiness: 0.1 })).toBe("24%: 14% for your credit, 10% as a new business");
    expect(downWords(0.14, { credit: 0.14, age: 0, miles: 0, newBusiness: 0 })).toBe("14%");
  });

  it("says what moved it and by how much, largest first, against a figure from at least a week back", async () => {
    const { g, c } = await start();
    for (let h = 0; h < 24 * 9; h++) g.stepHour();
    const w = g.w;
    const before = nextGoal(w, c, null).goal!;
    expect(goalMove(w, c, before)).toBeNull();
    const tier = before.key.startsWith("new-") ? (Object.keys(w.dealerIndex.tractor) as (keyof typeof w.dealerIndex.tractor)[]) : [];
    if (!tier.length) return;
    for (const t of tier) w.dealerIndex.tractor[t] *= 1.1;
    for (const t of Object.keys(w.dealerIndex.trailer) as (keyof typeof w.dealerIndex.trailer)[]) w.dealerIndex.trailer[t] *= 1.1;
    const after = truckChoices(w, c).all.find((x) => x.key === before.key)!;
    const m = goalMove(w, c, after)!;
    expect(m).not.toBeNull();
    expect(m.deltaFd).toBeGreaterThan(0);
    expect(m.causes[0]!.text).toMatch(/^the dealer's price rose 10% /);
    const line = goalMoveLine(m);
    expect(line).toMatch(/^Up [\d,]+ FD since \w{3} \d+: the dealer's price rose 10%/);
    expect(line).not.toMatch(/\dk\b/);
  }, 120_000);

  it("a month of costs carries the Dealer's own weekly payment on a new truck", async () => {
    const { g, c } = await start();
    const w = g.w;
    const k = w.cfg.equipmentFinance.purchase as { enabled: boolean };
    if (!k.enabled) return;
    const withLoan = monthOfCosts(w, c);
    k.enabled = false;
    const running = monthOfCosts(w, c);
    k.enabled = true;
    // The loan part is the Dealer sheet's own first weekly payment on the new Workhorse with a van, over a month's weeks.
    const g0 = truckChoices(w, c).all.find((x) => x.key.startsWith("new-") && x.need?.plan.loan && /Workhorse/.test(x.name) && /dry van/.test(x.name + x.sub));
    expect(g0).toBeDefined();
    expect(withLoan - running).toBeCloseTo(g0!.need!.plan.loan!.weekly * (w.cfg.time.daysPerMonth / 7), 6);
    // Help reads this player's own down payment, not the range.
    const step = helpTopics(w.cfg).flatMap((t) => t.steps).find((s) => s.text.startsWith("A loan covers the rest"))!;
    const fig = (step.fig as (w: unknown, c: unknown) => string)(w, c);
    expect(fig).toBe(`Your down payment on a new truck today is ${downWords(g0!.need!.downShare!, g0!.need!.downParts)}.`);
  }, 60_000);
});

/** Loads paid on delivery: the cash path and its warning read a signed factoring contract. */
describe("paid on delivery", () => {
  it("with factoring signed on owned trucks, the path counts their pay as it lands", async () => {
    const g = await TestGame.create(undefined, undefined, 2912, GAME_RUN);
    const c = g.join("Factor Freight", "fleet", "LAX")!;
    g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS });
    for (let h = 0; h < 24 * 8; h++) g.stepHour();
    const w = g.w;
    if (!w.cfg.token.payment.enabled) return;
    const before = cashPath(w, c);
    expect(paidOnDelivery(w, c)).toBeNull();
    expect(before.deliveredFd).toBe(0);
    g.act({ type: "set_pay_terms", terms: "factor" });
    const pod = paidOnDelivery(w, c)!;
    expect(pod).toMatchObject({ why: "factoring", share: 1 });
    expect(pod.fee).toBeGreaterThan(0);
    const after = cashPath(w, c);
    expect(after.onDelivery).toMatchObject({ why: "factoring" });
    expect(after.deliveredFd).toBeGreaterThanOrEqual(0);
    const flows = after.days.flatMap((d) => d.flows.filter((f) => f.kind === "delivered"));
    if (after.deliveredFd > 0.5) expect(flows.length).toBe(after.days.length);
  }, 120_000);
});

/** Ranks: one place, said the same way everywhere. */
describe("the Miles race's words", () => {
  it("says up when the place climbs, and names yesterday's place", () => {
    expect(RANKS.up(25, 364)).toBe("25 up from #364 yesterday");
    expect(RANKS.down(7, 373)).toBe("7 down from #373 yesterday");
  });
  it("the radio's passing lines carry no place number, which goes stale within the hour", () => {
    const v = { me: "Test Co", name: "Rival Co", rank: "12" } as never;
    for (const say of [...(WORDS.passed ?? []), ...((THEIR_WORDS as Record<string, ((v: never) => string)[]>).passed ?? [])]) expect(say(v)).not.toMatch(/#\d/);
  });
});

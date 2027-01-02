import { describe, expect, it } from "vitest";
import { companyAccount, type PurchaseLoan } from "@lanes/engine";
import { cashDipAhead, cashPath, nextWeeklyCheckDay } from "../src/figures.js";
import { loanRows } from "../src/finance.js";
import { weekBills, weekBillsFull } from "../src/ledger.js";
import { TestGame } from "../src/game.js";
import { GAME_RUN } from "./gamerun.js";

/** The cash path ahead (figures.ts cashPath): what Finance draws and the net-30 warning reads. */
describe("the cash path ahead", () => {
  const start = async () => {
    const g = await TestGame.create(undefined, undefined, 2912, GAME_RUN);
    const c = g.join("Cash Path Freight", "fleet", "LAX")!;
    const w = g.w;
    const acct = companyAccount(c.id);
    w.ledger.post(w.t, "faucet:test", acct, 50_000 - w.ledger.balance(acct), "test");
    return { w, c, today: Math.floor(w.t / w.cfg.time.gameMinutesPerDay) };
  };
  const loan = (borrowerId: number, weeksPaid: number): PurchaseLoan =>
    ({ id: 990_001, borrowerId, truckId: 0, originalFd: 104_000, principalFd: 104_000 - 1_000 * weeksPaid, weeklyRate: 0, termWeeks: 104, stakeFd: 0, missed: 0, status: "active" }) as PurchaseLoan;

  it("an invoice lands on its day, the weekly bills go out on each check day, and the days add up", async () => {
    const { w, c, today } = await start();
    c.weeklySpend = [7_000, 7_000, 7_000, 7_000];
    w.receivables.push({ id: 999_301, payer: 0, faucet: "faucet:test", payeeId: c.id, amountFd: 9_000, dueDay: today + 12, holder: c.id } as never);
    const p = cashPath(w, c);
    expect(p.days).toHaveLength(30);
    expect(p.days.filter((d) => d.flows.some((f) => f.kind === "invoice")).map((d) => d.day)).toEqual([today + 12]);
    const first = nextWeeklyCheckDay(w);
    expect(p.days.filter((d) => d.flows.some((f) => f.kind === "check")).map((d) => d.day)).toEqual([0, 7, 14, 21, 28].map((n) => first + n).filter((d) => d <= today + 30));
    expect(p.checkFd).toBeCloseTo(weekBillsFull(w, c), 6);
    // The average never held the holding cost (ledger.ts NOT_OUTFLOW), so the day's share doesn't lose it a second time.
    const holding = weekBills(w, c).rows.find((r) => r.kind === "holding")!.fd;
    expect(holding).toBeGreaterThan(400);
    expect(p.runningFd).toBeCloseTo((7_000 - weekBillsFull(w, c) + holding) / 7, 6);
    let bal = p.startFd;
    for (const d of p.days) {
      bal += d.flows.reduce((s, f) => s + f.fd, 0);
      expect(d.endFd).toBeCloseTo(bal, 6);
    }
  }, 60_000);

  it("a new loan's payments come on top of the average, which holds them once they have been paid for its weeks", async () => {
    const { w, c } = await start();
    c.weeklySpend = [7_000, 7_000, 7_000, 7_000];
    const before = cashPath(w, c).runningFd;
    w.purchaseLoans.push(loan(c.id, 0));
    expect(loanRows(w, c)[0]).toMatchObject({ weeklyFd: 1_000, weeksLeft: 104, weeksPaid: 0 });
    expect(cashPath(w, c).runningFd).toBeCloseTo(before, 6);
    w.purchaseLoans[w.purchaseLoans.length - 1] = loan(c.id, 2);
    expect(cashPath(w, c).runningFd).toBeCloseTo(before - 500 / 7, 6);
    w.purchaseLoans[w.purchaseLoans.length - 1] = loan(c.id, 10);
    expect(cashPath(w, c).runningFd).toBeCloseTo(before - 1_000 / 7, 6);
    expect(cashPath(w, c).days.flatMap((d) => d.flows).filter((f) => f.kind === "loans").every((f) => f.fd === -1_000)).toBe(true);
  }, 60_000);

  it("the month's fuel tax goes out at its close at the month's pace so far", async () => {
    const { w, c, today } = await start();
    c.weeklySpend = [7_000, 7_000, 7_000, 7_000];
    c.fuelGalMonth = 100 * ((today % w.cfg.time.daysPerMonth) + 1);
    const out = cashPath(w, c).days.flatMap((d) => d.flows.filter((f) => f.kind === "fuelTax").map((f) => ({ day: d.day, fd: f.fd })));
    if (!w.cfg.costs.fuelTax.enabled) return expect(out).toEqual([]);
    expect(out).toHaveLength(1);
    expect((out[0]!.day + 1) % w.cfg.time.daysPerMonth).toBe(0);
    expect(out[0]!.fd).toBeCloseTo(-100 * w.cfg.time.daysPerMonth * w.cfg.costs.fuelTax.perGal, 6);
  }, 60_000);

  it("the warning names the path's own first day under zero and its lowest", async () => {
    const { w, c, today } = await start();
    const acct = companyAccount(c.id);
    w.ledger.post(w.t, acct, "sink:test", w.ledger.balance(acct) - 1_000, "test");
    c.weeklySpend = [7_000, 7_000, 7_000, 7_000];
    w.receivables.push({ id: 999_302, payer: 0, faucet: "faucet:test", payeeId: c.id, amountFd: 60_000, dueDay: today + 24, holder: c.id } as never);
    const p = cashPath(w, c);
    const dip = cashDipAhead(w, c)!;
    expect(dip.day).toBe(p.days.find((d) => d.endFd < 0)!.day);
    expect(dip.lowFd).toBeCloseTo(-Math.min(...p.days.map((d) => d.endFd)), 6);
    expect(dip.landsDay).toBe(today + 24);
  }, 60_000);
});

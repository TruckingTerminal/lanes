import "./seed.js";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { autoStaff, companyAccount, dayOf, dispatchProfile, loanStakeAccount, operatingTrucks, poolOf, truckValue, weeklyPurchaseLoans, windUpFd, type Company, type PurchaseLoan, type World } from "@lanes/engine";
import { boardRows } from "../src/board.js";
import { seizureOf } from "../src/books.js";
import { PENDING } from "../src/copy-pending.js";
import { nextWeeklyCheckDay } from "../src/figures.js";
import { fdFull, pct, weekdayDate } from "../src/format.js";
import { TestGame } from "../src/game.js";
import { needs } from "../src/logic.js";
import { buyRisks, capRefusal, debtStop, defaultedLoans, dispatchTrade, heldHire, heldHireLines, homeFirst, loanTakeLine, stakeOutcome, teamWith, truckDefault } from "../src/ruleslines.js";
import { S } from "../src/state.js";
import { repoLine } from "../src/ui/HeroMoment.js";
import { GAME_RUN } from "./gamerun.js";

/** The player round of 2026-11-24, second page batch: screens that hid a rule the engine runs, said from the world. */

const src = (...p: string[]) => readFileSync(join(__dirname, "..", "src", ...p), "utf8");
const n = (id: number) => id;
const cashOf = (w: World, c: Company) => w.ledger.balance(companyAccount(c.id));
const setCash = (w: World, c: Company, fd: number) => {
  const d = cashOf(w, c) - fd;
  if (d > 0) w.ledger.post(w.t, companyAccount(c.id), "sink:test", d, "test");
  else if (d < 0) w.ledger.post(w.t, "faucet:test", companyAccount(c.id), -d, "test");
};
/** A purchase loan on `truckId`, its stake posted from the company's cash, as financePurchase leaves one. */
function loanOn(w: World, c: Company, truckId: number, principalFd: number, stakeFd: number, status: PurchaseLoan["status"], missed: number): PurchaseLoan {
  const loan: PurchaseLoan = { id: w.purchaseLoans.length + 1, borrowerId: c.id, orderId: 0, truckId, originalFd: principalFd, principalFd, weeklyRate: 0.003, termWeeks: 104, stakeFd, missed, status };
  w.purchaseLoans.push(loan);
  if (stakeFd > 0) w.ledger.post(w.t, companyAccount(c.id), loanStakeAccount(loan.id), stakeFd, "test-stake");
  return loan;
}

describe("item 1: a loan in default is listed, never 'No loans', and the truck says so", () => {
  it("lists it with when the lender takes the truck, on Finance and on the truck's card", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const c = g.join("Default Freight", "oo", "CMH")!;
    const w = g.w;
    const t = w.trucksByCompany.get(c.id)![0]!;
    expect(defaultedLoans(w, c)).toEqual([]);
    const loan = loanOn(w, c, t.id, 30_000, 0, "defaulted", 2);
    expect(defaultedLoans(w, c)).toEqual([{ kind: "purchase", id: loan.id, truckId: t.id, owedFd: 30_000 }]);
    expect(truckDefault(w, t)?.id).toBe(loan.id);
    // A purchase loan's truck goes at its next delivery or a weekly check (seize, from weeklyPurchaseLoans), the check named by its day.
    expect(loanTakeLine(w, defaultedLoans(w, c)[0]!, n)).toBe(PENDING.loanTakeDelivery(t.id, weekdayDate(nextWeeklyCheckDay(w))));
    // An equipment loan's at a day's end (repossessDefaults); a truck on order once it's handed over.
    expect(loanTakeLine(w, { kind: "equipment", id: 1, truckId: t.id, owedFd: 1 }, n)).toBe(PENDING.loanTakeDaily(t.id));
    expect(loanTakeLine(w, { kind: "purchase", id: 1, truckId: 0, owedFd: 1 }, n)).toBe(PENDING.loanTakeOnOrder);
    expect(PENDING.loanDefaulted(t.id, "purchase loan", fdFull(30_000))).toContain("no more payments are taken");
  }, 120_000);

  it("Finance says 'No loans.' only with none in default, its link counts them, and the card doesn't read 'owned'", () => {
    const fin = src("ui", "panels", "Finance.tsx");
    expect(fin).toContain(") : defaulted.length ? null : (");
    expect(fin).toContain("!loanRows(w, c).length && !defaultedLoans(w, c).length");
    expect(fin).toContain("defaulted ? PENDING.linkLoansDefaulted(defaulted)");
    const fleet = src("ui", "panels", "Fleet.tsx");
    expect(fleet).toContain(": inDefault ? (");
    expect(fleet).toContain("PENDING.truckInDefault(fdFull(truckValue(w, t)))");
  });
});

describe("item 2: the repossession sheet carries its own figures", () => {
  async function seize(principalShare: number) {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const c = g.join("Seized Freight", "oo", "CMH")!;
    const w = g.w;
    const t = w.trucksByCompany.get(c.id)![0]!;
    t.lease = "owned";
    t.status = "idle";
    setCash(w, c, 50_000);
    const value = truckValue(w, t);
    const owed = Math.round(value * principalShare);
    const loan = loanOn(w, c, t.id, owed, 2_000, "defaulted", 2);
    const cash0 = cashOf(w, c);
    weeklyPurchaseLoans(w);
    return { g, w, c, t, loan, value, owed, cash0 };
  }

  it("worth more than the loan: the value, the loan, what came over it and the stake back; cash moves by exactly that", async () => {
    const { w, c, t, loan, value, owed, cash0 } = await seize(0.5);
    expect(loan.seized).toBe(true);
    const s = seizureOf(w, loan.id)!;
    expect(s.valueFd).toBeCloseTo(value, 1);
    expect(s.owedFd).toBeCloseTo(owed, 1);
    expect(s.overFd).toBeCloseTo(value - owed, 1);
    expect(s.stakeBackFd).toBeCloseTo(2_000, 1);
    expect(cashOf(w, c) - cash0).toBeCloseTo(s.overFd + s.stakeBackFd - s.cashTakenFd, 1);
    const line = repoLine(w, c.id, t.id, loan.missed, s);
    expect(line).toContain(PENDING.repoFigures(t.id, fdFull(value), fdFull(owed)));
    expect(line).toContain(PENDING.repoOver(fdFull(value - owed), fdFull(2_000)));
    expect(line).toContain(PENDING.repoCashNow(fdFull(cashOf(w, c))));
    expect(line).not.toContain("news");
  }, 120_000);

  it("worth less: what the truck covered, the stake kept, the cash taken and what's written off add up to the loan", async () => {
    const { w, c, t, loan, value, owed } = await seize(1.5);
    const s = seizureOf(w, loan.id)!;
    expect(s.owedFd).toBeCloseTo(owed, 1);
    expect(s.overFd).toBe(0);
    expect(s.stakeKeptFd).toBeCloseTo(2_000, 1);
    const written = s.owedFd - value - s.stakeKeptFd - s.cashTakenFd;
    expect(written).toBeGreaterThanOrEqual(-0.5);
    expect(repoLine(w, c.id, t.id, loan.missed, s)).toContain(PENDING.repoShort(fdFull(value), fdFull(2_000), s.cashTakenFd > 0.5 ? fdFull(s.cashTakenFd) : null, written > 0.5 ? fdFull(written) : null));
  }, 120_000);

  it("the sheet reads the figures, not today's news", () => {
    expect(src("ui", "HeroMoment.tsx")).toContain("line: repoLine(w, c.id, truckNo(t.id), l.missed, seizureOf(w, l.id))");
  });
});

describe("item 3: a hire auto-staff held is said once, with the truck, the figures and the way", () => {
  it("the engine's held driver hire shows on Needs you's seat row, Staff and the truck's card", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const c = g.join("Held Freight", "fleet", "LAX")!;
    S.game = g;
    try {
      const w = g.w;
      const trucks = w.trucksByCompany.get(c.id)!;
      const first = trucks.find((t) => t.driverId > 0)!;
      const empty = trucks.find((t) => !t.driverId)!;
      const row = boardRows(w, c, first, { dest: "any", maxDh: 300, query: "" }).find((r) => !r.block)!;
      expect(g.act({ type: "book_load", truckId: first.id, loadId: row.l.id }).ok).toBe(true);
      c.autoStaff = true;
      setCash(w, c, 100);
      autoStaff(w, c); // the guard holds the pool hire for the empty seat (guard.hireCoverWeeks)
      expect(c.hireBlock?.kind).toBe("driver");
      const h = heldHire(w, c)!;
      expect(h.truck?.id).toBe(empty.id);
      expect(h.weeks).toBe(w.cfg.guard.hireCoverWeeks);
      const lines = heldHireLines(w, c, (id) => id)!;
      expect(lines.text).toBe(PENDING.hireHeld(PENDING.hireHeldWho("driver", empty.id), h.weeks, fdFull(h.needFd), fdFull(h.weeklyFd), fdFull(100)));
      expect(lines.way).toBe(PENDING.hireHeldWay(fdFull(h.needFd)));
      const seat = needs().filter((x) => x.key === `driver:${empty.id}` || x.key.startsWith("held:"));
      expect(seat).toHaveLength(1);
      expect(seat[0]!.text).toContain(fdFull(h.needFd));
      // With cash over the figure, the way is the next pass; with auto-staff off, nothing is said.
      setCash(w, c, h.needFd + 1);
      expect(heldHireLines(w, c, (id) => id)!.way).toBe(PENDING.hireHeldWayNow);
      c.autoStaff = false;
      expect(heldHire(w, c)).toBeNull();
    } finally {
      S.game = null;
    }
    expect(src("ui", "panels", "Staff.tsx")).toContain("<Card alert need={held.key}>");
    expect(src("ui", "panels", "Fleet.tsx")).toContain("held && held.truckId === t.id");
  }, 120_000);
});

describe("items 5 to 8: the sheets say the rule before the tap", () => {
  it("item 5: a truck no driver is free for says the empty seat and when payments start; none when it replaces the lease", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const c = g.join("Buy Freight", "oo", "CMH")!;
    const w = g.w;
    expect(buyRisks(w, c, true, false)[0]).toBe(PENDING.buyNoDriver(weekdayDate(nextWeeklyCheckDay(w))));
    expect(buyRisks(w, c, false, false)[0]).toBe(PENDING.buyNoDriver(null));
    expect(buyRisks(w, c, true, true)).toEqual([]);
    // The span it stretches, as dispatchProfile counts it with the new truck on the road.
    const run = operatingTrucks(w, c.id) + 1;
    const prof = dispatchProfile(w, c, run);
    expect(buyRisks(w, c, false, false).some((x) => x.startsWith("With this one you'd run"))).toBe(prof.coverage < 1);
    expect(src("ui", "panels", "Showroom.tsx")).toContain("...buyRisks(w, c, !!a.finance, replacing)");
  }, 120_000);

  it("item 6: a dispatcher's trade in figures matches what the hire then does", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const c = g.join("Dispatch Freight", "fleet", "LAX")!;
    const w = g.w;
    const op = operatingTrucks(w, c.id);
    const before = dispatchProfile(w, c, op);
    expect(teamWith(w, c, op)).toEqual({ span: before.span, skill: before.skill });
    // The least-skilled dispatcher whose hire moves the skill as the sheet shows it: in the warm world since 0.27.0 the
    // pool's least-skilled one leaves it unchanged, and the line then says it stays (checked below).
    const pool = poolOf(w, "dispatcher").sort((a, b) => a.skill - b.skill);
    const d = pool.find((x) => pct(teamWith(w, c, op, x).skill) !== pct(before.skill))!;
    expect(d).toBeDefined();
    const predicted = teamWith(w, c, op, d);
    const lines = dispatchTrade(w, c, d);
    expect(lines[0]).toContain(`${pct(before.skill)} to ${pct(predicted.skill)}`);
    const same = pool.find((x) => pct(teamWith(w, c, op, x).skill) === pct(before.skill));
    if (same) expect(dispatchTrade(w, c, same)[0]).toContain(`Your dispatch skill stays at ${pct(before.skill)}.`);
    expect(lines.includes(PENDING.hireDispatchLower)).toBe(predicted.skill < before.skill - 0.005);
    expect(g.act({ type: "offer_staff", staffId: d.id, pay: d.pay > 0 ? d.pay : 2_000 }).ok).toBe(true);
    if (d.companyId === c.id) {
      const after = dispatchProfile(w, c, operatingTrucks(w, c.id));
      expect(after.span).toBe(predicted.span);
      expect(after.skill).toBeCloseTo(predicted.skill, 9);
    }
  }, 120_000);

  it("item 7: a driver past the home rule goes home first, for the rule's days, and the truck rolls after", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const c = g.join("Home Freight", "oo", "CMH")!;
    const w = g.w;
    const t = w.trucksByCompany.get(c.id)![0]!;
    const hm = c.orders.find((o) => o.kind === "homeTime") as { afterDays: number; restDays: number };
    const s = poolOf(w, "driver")[0]!;
    s.awayDays = 0;
    expect(homeFirst(w, c, s, t, n)).toBeNull();
    s.awayDays = hm.afterDays + 3;
    expect(homeFirst(w, c, s, t, n)).toBe(`${PENDING.hireHomeFirst(s.name, s.awayDays, hm.afterDays)} ${PENDING.hireHomeHere(hm.restDays, t.id, weekdayDate(dayOf(w.t, w.cfg) + hm.restDays))}`);
  }, 120_000);

  it("item 8: a stake says what it opens, what it doesn't by itself, and how it comes back", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const c = g.join("Stake Freight", "oo", "CMH")!;
    const w = g.w;
    const k = w.cfg.token.staking;
    const small = stakeOutcome(w, c, 100);
    expect(small.opens).toBe(false);
    expect(small.lines[0]).toBe(PENDING.stakeOpensNothing);
    expect(small.lines.at(-1)).toBe(PENDING.stakeBack(k.exitDays, pct(1 - k.instantHaircut)));
    const tier = k.truckTiers.find(([trucks]) => trucks > 5);
    if (k.enabled && tier && !k.lockDiscounts.enabled) {
      const big = stakeOutcome(w, c, tier[1]);
      // The truck count moves only as far as the yard lets it; where the yard holds it, the sheet says so.
      expect(big.lines.some((x) => x.startsWith("Trucks you can run") || x.startsWith("Your yard holds"))).toBe(true);
    }
    expect(src("ui", "panels", "Finance.tsx")).toContain('open({ kind: "stake", fd: Math.min(field(), Math.max(0, cash)) })');
  }, 120_000);
});

describe("item 9, item 10 and question 11", () => {
  it("item 9: the way out says what the check needs, and the figures add up", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const c = g.join("Debt Freight", "oo", "CMH")!;
    const w = g.w;
    expect(debtStop(w, c)).toBeNull();
    setCash(w, c, -20_000);
    const d = debtStop(w, c)!;
    const line = -w.cfg.insolvency.debtLimitFd;
    const now = windUpFd(w, c);
    // need = line − now + bills, with the bills never below zero.
    expect(d.needFd).toBeGreaterThanOrEqual(line - now - 0.01);
    expect(d.lines[0]).toContain(`${fdFull(now)} FD`);
    expect(d.lines[0]).toContain(`${fdFull(d.needFd)} FD more`);
    expect(src("ui", "WhatNow.tsx")).toContain("PENDING.loanDefaultAll(fd(a.paymentFd), others.length, fd(all))");
  }, 120_000);

  it("item 10: the bond is the posted stake, its cap is said at the start and on Money, and more can be posted with a confirm", () => {
    const b = src("ui", "panels", "Brokerage.tsx");
    expect(b).toContain("const bond = postedBondFd(c);");
    expect(b).toContain("PENDING.bondCapsFreight(fd(bond))");
    expect(b).toContain("<PostBond c={c} />");
    expect(b).toContain('{ type: "stake_fd", fd: ask }');
    expect(b).toContain("PENDING.bondSheetRaises(fd(bond + ask))");
  });

  it("question 11: the truck cap's refusal names the cap that binds", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const c = g.join("Cap Freight", "oo", "CMH")!;
    expect(capRefusal(g.w, c, "the company is at its truck limit")).toMatch(/^No room for another truck: /);
    expect(capRefusal(g.w, c, "not enough FD")).toBe("not enough FD");
  }, 120_000);
});

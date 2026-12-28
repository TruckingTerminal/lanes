import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  centUp,
  companyAccount,
  createTruck,
  cureCost,
  dayOf,
  handBidFloorBlock,
  handBidFloorFd,
  inCureWeek,
  leaseTakeNeedFd,
  leaseTermLeftFd,
  loanOnTruck,
  maxLeaseRent,
  newStaff,
  offerLease,
  openBonusesOf,
  payFloor,
  seatDriver,
  takeLease,
  windUpFd,
  type Company,
  type GameEvent,
  type Load,
  type PurchaseLoan,
  type Truck,
  type World,
} from "@lanes/engine";
import { bidFloorOf } from "../src/board.js";
import { PENDING } from "../src/copy-pending.js";
import { FIXES } from "../src/copy-fixes.js";
import { nextWeeklyCheckDay } from "../src/figures.js";
import { fdFull, weekdayDate } from "../src/format.js";
import { TestGame } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { cureSentence } from "../src/guide/growth.js";
import { datedReason, leaseBackCost, leaseRentCap, leaseTakeNeed } from "../src/leaseui.js";
import { insuranceAtCheck, weekBills, weekBillsFull, weekCosts, type WeekBillKind } from "../src/ledger.js";
import { attentionItems, needs } from "../src/logic.js";
import { nextAction } from "../src/nextstep.js";
import { cureLine, cureWords, debtStop, defaultedLoans, loanArrearsLine, loanCure, loanCures, loanDefaultedLine, loanTakeLine } from "../src/ruleslines.js";
import { weekCostsFd } from "../src/reserveui.js";
import { S } from "../src/state.js";
import { truckNumber } from "../src/trucknos.js";
import { cureTap } from "../src/ui/panels/Finance.js";
import { poachBonusOf } from "../src/ui/panels/Staff.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P31: a truck loan in default has a week to be restored (equipmentFinance.purchase.cure), said where a default
 * is said, with a button on the loan's card; five figures read from the engine's exports; and one list of the bills the
 * next weekly check charges (ledger.ts weekBills), which Money, the debt line, the low-cash line, the Reserve and the
 * first week's daily spend all read.
 */
const here = dirname(fileURLToPath(import.meta.url));
const src = (...p: string[]): string => readFileSync(join(here, "..", "src", ...p), "utf8");
const cashOf = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));
const setCash = (w: World, c: Company, fd: number): void => {
  const d = Math.round((cashOf(w, c) - fd) * 100) / 100;
  if (d > 0) w.ledger.post(w.t, companyAccount(c.id), "sink:test", d, "test");
  else if (d < 0) w.ledger.post(w.t, "faucet:test", companyAccount(c.id), -d, "test");
};
const n = (id: number): number => id;

async function world(seed = 3101): Promise<{ g: TestGame; w: World; c: Company; events: GameEvent[] }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Week Bills Freight", "oo", "LAX")!;
  const events: GameEvent[] = [];
  g.onEvent((e) => events.push(e));
  return { g, w: g.w, c, events };
}

/** The minute the next weekly check runs: the close of its day (step.ts, as a day ends). */
const checkT = (w: World): number => (nextWeeklyCheckDay(w) + 1) * w.cfg.time.gameMinutesPerDay;

/** Steps the world to the hour before the next weekly check's close. */
function toCheckEve(g: TestGame): void {
  const at = checkT(g.w) - 60;
  while (g.w.t < at) g.stepHour();
}

/** Every posting from the company's cash during `f`, by what it was for. */
function takenDuring(w: World, c: Company, f: () => void): { to: string; fd: number; ref: string }[] {
  const out: { to: string; fd: number; ref: string }[] = [];
  const acct = companyAccount(c.id);
  const post = w.ledger.post.bind(w.ledger);
  w.ledger.post = (t, from, to, fd, ref, mode) => {
    if (from === acct) out.push({ to, fd: Math.round(fd * 100) / 100, ref });
    return post(t, from, to, fd, ref, mode);
  };
  try {
    f();
  } finally {
    w.ledger.post = post;
  }
  return out;
}

/** What the ledger took for each bill, by the sink or reference the engine posts it under. */
function byBill(posts: { to: string; fd: number; ref: string }[]): Partial<Record<WeekBillKind, number>> {
  const kindOf = (p: { to: string; ref: string }): WeekBillKind | null =>
    p.to === "sink:npc_lease"
      ? "leaseMinimum"
      : p.to === "sink:trailer_rent"
        ? "trailerRent"
        : p.ref.startsWith("lease:week:")
          ? "leaseIn"
          : p.to === "sink:dispatch"
            ? "dispatchers"
            : p.to === "sink:management"
              ? "managers"
              : p.to === "sink:insurance" || p.ref.startsWith("pool:insurance:premium")
                ? "insurance"
                : p.to === "sink:yard"
                  ? "yard"
                  : p.to === "sink:fleet_overhead"
                    ? "overhead"
                    : p.to === "sink:facility_upkeep"
                      ? "facilities"
                      : p.to === "sink:business_upkeep"
                        ? "businesses"
                        : p.to === "sink:holding_cost"
                          ? "holding"
                          : null;
  const out: Partial<Record<WeekBillKind, number>> = {};
  for (const p of posts) {
    const k = kindOf(p);
    if (k) out[k] = Math.round(((out[k] ?? 0) + p.fd) * 100) / 100;
  }
  return out;
}

/** A hired person of `kind` at the company. */
function hire(w: World, c: Company, kind: "driver" | "dispatcher" | "opsManager", pay: number) {
  const s = newStaff(w, kind, 0.6, 0.6);
  s.status = "employed";
  s.companyId = c.id;
  s.pay = pay;
  w.staffByCompany.get(c.id)!.push(s);
  return s;
}

describe("page batch P31, item C: one list of the bills the next weekly check charges", () => {
  it("every bill of a company with all of them, each row what the ledger then takes for it", async () => {
    const { g, w, c } = await world();
    c.orders = []; // the trucks stand where they are, so nothing moves between the rows and the check
    const npc = w.trucksByCompany.get(c.id)!.find((t) => t.lease === "npc")!;
    expect(npc).toBeDefined();
    // An owned tractor that pulls a rented trailer, with a hired driver.
    const owned = createTruck(w, c, "owned", "workhorse", "reefer", undefined, c.homeHub, "fit");
    seatDriver(w, hire(w, c, "driver", 0.6), owned);
    expect(w.trailersByCompany.get(c.id)!.some((tr) => tr.lease === "rental")).toBe(true);
    // A fourth tractor, so the fleet overhead (the first three free) bills one.
    seatDriver(w, hire(w, c, "driver", 0.6), createTruck(w, c, "owned", "workhorse", "van"));
    // A tractor leased in from another company.
    const lessor = w.companies.find((x) => !x.human && x.role === "carrier" && x.liquidatingSince === null && w.trucksByCompany.get(x.id)!.some((t) => t.lease === "owned" && t.status === "idle" && !loanOnTruck(w, t.id)))!;
    lessor.human = true;
    const tractor = w.trucksByCompany.get(lessor.id)!.find((t) => t.lease === "owned" && t.status === "idle" && !loanOnTruck(w, t.id))!;
    const rent = w.cfg.assets.playerLeases.weeklyFdRange[0];
    expect(offerLease(w, lessor, tractor, rent, 2)).toBeNull();
    setCash(w, c, 60_000);
    expect(takeLease(w, c, w.leaseOffers.at(-1)!)).toBeNull();
    expect(tractor.companyId).toBe(c.id);
    // A dispatcher, an operations manager and a warehouse.
    hire(w, c, "dispatcher", 1_400);
    hire(w, c, "opsManager", 1_500);
    w.facilities.push({ id: w.facilities.length + 1, type: "warehouse", ownerId: c.id, hub: c.homeHub, equipment: "van", boughtDay: dayOf(w.t, w.cfg), netFd: 0 });
    toCheckEve(g);
    setCash(w, c, 60_000);
    const bills = weekBills(w, c);
    const ins = insuranceAtCheck(w, c);
    const kinds = bills.rows.map((r) => r.kind);
    for (const k of ["leaseMinimum", "trailerRent", "leaseIn", "dispatchers", "managers", "insurance", "yard", "overhead", "facilities"] as const) expect(kinds).toContain(k);
    expect(bills.day).toBe(nextWeeklyCheckDay(w));
    expect(bills.fd).toBeCloseTo(bills.rows.reduce((s, r) => s + r.fd, 0), 6);
    const taken = byBill(takenDuring(w, c, () => g.stepHour()));
    expect(dayOf(w.t, w.cfg)).toBe(bills.day + 1);
    // Each bill to the cent; the holding cost, on cash after the day's own costs at that close, about (within 1%).
    for (const r of bills.rows) {
      if (r.kind === "holding") expect(Math.abs((taken.holding ?? 0) - r.fd)).toBeLessThan(0.01 * r.fd + 0.01);
      else expect([r.kind, taken[r.kind] ?? 0]).toEqual([r.kind, Math.round(r.fd * 100) / 100]);
    }
    for (const [k, fd] of Object.entries(taken)) if ((fd ?? 0) >= 0.01) expect(kinds).toContain(k);
    // The Company card's insurance: the same figure, with the two parts that make it.
    expect(Math.round(ins.total * 100) / 100).toBe(bills.rows.find((r) => r.kind === "insurance")!.fd);
    expect(ins.liability + ins.damage).toBeCloseTo(ins.total, 6);
    expect(ins.damage).toBeGreaterThan(0);
    expect(src("ui", "panels", "Company.tsx")).toContain("const ins = insuranceAtCheck(w, c);");
  }, 240_000);

  it("a company with one NPC-leased truck: the lease minimum still unpaid, and nothing else", async () => {
    const { g, w, c } = await world(3102);
    toCheckEve(g);
    setCash(w, c, 5_000);
    const bills = weekBills(w, c);
    const taken = byBill(takenDuring(w, c, () => g.stepHour()));
    for (const r of bills.rows) expect([r.kind, taken[r.kind] ?? 0]).toEqual([r.kind, Math.round(r.fd * 100) / 100]);
    for (const [k, fd] of Object.entries(taken)) if ((fd ?? 0) >= 0.01) expect(bills.rows.map((r) => r.kind)).toContain(k);
    // A week's cost keeps the full lease minimum (the Reserve's week, the first week's daily spend).
    expect(weekBillsFull(w, c)).toBeGreaterThanOrEqual(bills.fd - 0.005);
  }, 240_000);

  it("the debt line's figure: raise exactly that before the check and the count stops; 50 FD less and it goes on", async () => {
    const { g, w, c } = await world(3103);
    // Quiet at the check's close: no orders, and the truck parked at the eve, so no idle fuel or per diem lands beside the bills.
    c.orders = [];
    const truck = w.trucksByCompany.get(c.id)![0]!;
    toCheckEve(g);
    expect(truck.status).toBe("idle");
    truck.status = "parked";
    const line = -w.cfg.insolvency.debtLimitFd;
    setCash(w, c, -20_000);
    expect(windUpFd(w, c)).toBeLessThan(line);
    let stop = debtStop(w, c)!;
    expect(stop.lines[0]).toContain(`${fdFull(stop.needFd)} FD more`);
    expect(stop.lines[0]).toContain(`${fdFull(weekBills(w, c).fd)} FD`);
    setCash(w, c, cashOf(w, c) + stop.needFd - 50);
    g.stepHour();
    expect(c.weeksInDebt).toBe(1);
    toCheckEve(g);
    truck.status = "parked";
    stop = debtStop(w, c)!;
    setCash(w, c, cashOf(w, c) + stop.needFd);
    g.stepHour();
    expect(c.weeksInDebt).toBe(0);
  }, 240_000);

  it("the readers: Money's rows and sum, the low-cash line, the Reserve's week, the daily spend, the yard's Running row", async () => {
    const { w, c } = await world(3104);
    const bills = weekBills(w, c);
    expect(PENDING.cashLowBills("1,200", "3,400", "Sat Mar 7")).toBe("Cash is low: 1,200 FD, with about 3,400 FD of bills due at the weekly check on Sat Mar 7.");
    expect(PENDING.weekBillsSum(fdFull(bills.fd), weekdayDate(bills.day))).toBe(`${fdFull(bills.fd)} FD on ${weekdayDate(bills.day)}`);
    const logic = src("logic.tsx");
    expect(logic).toContain("PENDING.cashLowBills(fd(bal), fd(bills.fd), weekdayDate(bills.day))");
    expect(logic).not.toContain("* 250");
    const money = src("ui", "panels", "Money.tsx");
    expect(money).toContain("bills.rows.flatMap((r) => [");
    expect(money).toContain("PENDING.weekBillsSum(fdFull(bills.fd), weekdayDate(bills.day))");
    expect(src("ruleslines.ts")).toContain("const bills = weekBills(w, c).fd;");
    expect(src("figures.ts")).toContain("return weekBillsFull(w, c) / 7 + k.perDiemPerDay + run;");
    // The Reserve's week: the check's bills with the full minimum, per diem for the week and the loans' payments.
    expect(weekCostsFd(w, c)).toBeCloseTo(weekBillsFull(w, c) + 7 * weekCosts(w, c).perDiemPerDay, 6);
    // A tractor leased in is leased, not owned, on the yard's Running row.
    const yard = src("ui", "panels", "Yard.tsx");
    expect(yard).toContain("t.lease === \"owned\" && t.status !== \"retired\" && !leasedIn(t)");
    expect(yard).toContain("(t.lease !== \"owned\" || leasedIn(t)) && t.status !== \"retired\"");
  }, 120_000);
});

/** A purchase loan on `truck`, one payment from default, and no cash to pay it. */
function loanOnTheBrink(w: World, c: Company, truck: Truck): PurchaseLoan {
  const loan: PurchaseLoan = { id: w.purchaseLoans.length + 1, borrowerId: c.id, orderId: 0, truckId: truck.id, originalFd: 52_000, principalFd: 52_000, weeklyRate: 0.004, termWeeks: 52, stakeFd: 0, missed: w.cfg.equipmentFinance.purchase.missedToDefault - 1, status: "active", missedOwed: { interestFd: 208, premiumFd: 0, principalFd: 1_000 } };
  w.purchaseLoans.push(loan);
  return loan;
}

describe("page batch P31, item A: a truck loan in default, and the week to pay what is owed", () => {
  it("the feed's line, the card's figures and its button, What now?'s first item, the dated refusal, and outside the week as before", async () => {
    const { g, w, c, events } = await world(3105);
    const truck = createTruck(w, c, "owned", "workhorse", "van");
    truck.hub = truck.targetHub = c.homeHub;
    const loan = loanOnTheBrink(w, c, truck);
    // Before the default: the loan would default, and a week follows; not that the lender takes the truck at that check.
    const left = 1;
    const before = loanArrearsLine(w, c, truck.id, loan.missed, left, n);
    expect(before).toBe(PENDING.loanArrearsCure(truck.id, loan.missed, left));
    expect(before).toContain("the loan defaults. You then have a week to pay what you owe plus a late fee");
    expect(PENDING.loanDefaultActionCure(1, truck.id, "Sat Mar 7")).toBe(`You've missed 1 payment. If you miss the next one, the loan on truck ${truck.id} defaults on Sat Mar 7. You then have a week to pay what you owe plus a late fee.`);
    const bot = w.companies.find((x) => !x.human && x.role === "carrier")!;
    expect(loanArrearsLine(w, bot, truck.id, 1, 1, n)).toBe(FIXES.loanArrears(truck.id, 1, 1));
    expect(src("ui", "WhatNow.tsx")).toContain("(cureBinds(w, c) ? PENDING.loanDefaultActionCure : PENDING.loanDefaultAction)(a.missed, n, shortDate(a.day))");
    expect(src("ui", "panels", "Money.tsx")).toContain("loanArrearsLine(w, c, l.truckId, l.missed, left, truckNo)");
    // The check defaults it and takes no truck: the feed says the sum, the day and what happens otherwise, in red.
    toCheckEve(g);
    setCash(w, c, 0);
    g.stepHour();
    expect(loan.status).toBe("defaulted");
    expect(inCureWeek(w, loan)).toBe(true);
    expect(truck.companyId).toBe(c.id);
    setCash(w, c, 0);
    const e = events.find((x): x is Extract<GameEvent, { kind: "loanDefaulted" }> => x.kind === "loanDefaulted" && x.loanId === loan.id)!;
    expect(e).toBeDefined();
    const cost = cureCost(w, loan);
    const up = (fd: number) => fdFull(Math.ceil(fd - 0.005));
    // The sum rounded up, the fee the same way, and what is owed as the rest, so the two add up to the sum said.
    const owed = fdFull(Math.ceil(cost.dueFd - 0.005) - Math.ceil(cost.feeFd - 0.005));
    const day = weekdayDate(nextWeeklyCheckDay(w));
    expect(e.byDay).toBe(nextWeeklyCheckDay(w));
    const feedLine = loanDefaultedLine(w, e, n);
    expect(feedLine).toBe(PENDING.cureFeed(`Truck ${truck.id}`, owed, up(cost.feeFd), up(cost.dueFd), day, PENDING.cureElseDelivery(truck.id)));
    expect(feedLine).toBe(
      `The loan on Truck ${truck.id} is in default. You owe ${owed} FD of missed payments and a ${up(cost.feeFd)} FD late fee, ${up(cost.dueFd)} FD in all. Pay it from cash before the weekly check on ${day} and the loan goes on as before. Otherwise the lender takes Truck ${truck.id} at that check if it's idle or parked at a hub. If it isn't, the lender takes it when it next delivers.`,
    );
    // Figures with cents: 100.20 owed and a 5.01 fee are 105.21, said as 106, of which 6 the fee and 100 the payments; and a
    // truck still on order.
    expect(loanDefaultedLine(w, { truckId: 0, owedFd: 100.2, feeFd: 5.01, dueFd: 105.21, byDay: e.byDay }, n)).toBe(
      `The loan on the truck on order is in default. You owe 100 FD of missed payments and a 6 FD late fee, 106 FD in all. Pay it from cash before the weekly check on ${day} and the loan goes on as before. Otherwise, once the dealer hands the truck over, the lender takes it at the first weekly check that finds it idle or parked at a hub, or when it next delivers.`,
    );
    const main = src("main.tsx");
    expect(main).toContain('if (e.kind === "loanDefaulted") push(s, loanDefaultedLine(w, e, truckNo), "bad");');
    // The card: the same figures, the cash held, and the button worded with the sum, shut while cash is short.
    const cure = loanCure(w, loan.id)!;
    expect(cure).toMatchObject({ owedFd: cost.owedFd, feeFd: cost.feeFd, dueFd: cost.dueFd, byDay: nextWeeklyCheckDay(w), cashFd: 0 });
    const v = cureWords(w, cure, n);
    expect(v.more).toBe(up(cost.dueFd));
    expect(PENDING.cureCard(v.truck, v.owed, v.fee, v.due, v.day, v.cash)).toBe(`To keep Truck ${truck.id}, pay ${up(cost.dueFd)} FD from cash before the weekly check on ${day}. That's ${owed} FD of missed payments and a ${up(cost.feeFd)} FD late fee. You have 0 FD.`);
    expect(PENDING.cureShort(v.more!)).toBe(`You need ${up(cost.dueFd)} FD more.`);
    expect(PENDING.cureButton(v.due, v.truck)).toBe(`Pay ${up(cost.dueFd)} FD, keep Truck ${truck.id}`);
    const finance = src("ui", "panels", "Finance.tsx");
    expect(finance).toContain('<Btn act="cure_loan" primary disabled={v.more !== null} help="finance.cure" shut={v.more ? PENDING.cureShort(v.more) : null} onClick={tap}>');
    expect(finance).toContain('{ type: "cure_loan", loanId: cure.loanId }');
    setCash(w, c, cost.dueFd - 40);
    expect(cureWords(w, loanCure(w, loan.id)!, n).more).toBe("40");
    // Everywhere else a default is said: the sum, the day and what happens otherwise; What now? puts paying it first.
    const said = cureLine(w, loanCure(w, loan.id)!, n);
    expect(said).toBe(`This loan is in default. To keep Truck ${truck.id}, pay ${up(cost.dueFd)} FD (missed payments and the late fee) before the weekly check on ${day}. ${PENDING.cureElseDelivery(truck.id)}`);
    expect(loanTakeLine(w, defaultedLoans(w, c).find((l) => l.id === loan.id)!, n)).toBe(said);
    expect(loanCures(w, c).map((x) => x.loanId)).toEqual([loan.id]);
    const now = nextAction(w.cfg, w, c);
    expect(now).toMatchObject({ rule: 1, kind: "loanCure", loanId: loan.id, truckId: truck.id, byDay: nextWeeklyCheckDay(w) });
    expect(PENDING.cureNowAction(v.due, v.day, v.truck)).toBe(`Pay ${up(cost.dueFd)} FD before the weekly check on ${day} to keep Truck ${truck.id}`);
    expect(src("ui", "WhatNow.tsx")).toContain('go: () => openFinanceAt("fin-default")');
    expect(finance).toContain('id={i === 0 ? "fin-default" : undefined}');
    // Needs you, both lists: the loan first, keyed by its truck, with the sum and the day; gone once nothing is in its week.
    S.game = g as never;
    try {
      const need = `Pay ${up(cost.dueFd)} FD before the weekly check on ${day} to keep Truck ${truckNumber(w, truck)}.`;
      expect(attentionItems()[0]).toMatchObject({ key: `cure:${truck.id}`, text: need, tone: "bad" });
      expect(needs()[0]).toMatchObject({ key: `cure:${truck.id}`, text: need, tab: "finance", target: "#fin-default", button: "See the loan", dueMin: (loan.cureByDay! + 1) * w.cfg.time.gameMinutesPerDay });
      loan.status = "active";
      expect(attentionItems().some((a) => a.key.startsWith("cure:"))).toBe(false);
      expect(needs().some((a) => a.key.startsWith("cure:"))).toBe(false);
    } finally {
      loan.status = "defaulted";
      S.game = null;
    }
    // The card's first line inside the week leaves off that no more payments are taken.
    expect(PENDING.loanDefaulted(2, "purchase loan", "52,208", true)).toBe("Truck 2 · purchase loan · in default · 52,208 FD owed");
    expect(PENDING.loanDefaulted(2, "purchase loan", "52,208")).toBe("Truck 2 · purchase loan · in default · 52,208 FD owed · no more payments are taken");
    // The return card leaves the loan's row to Needs you under it (said once) and keeps the week for Julia's line.
    expect(src("ui", "ReturnCard.tsx")).not.toContain("for (const text of awayCureLines(w, c, truckNo))");
    expect(src("ui", "ReturnCard.tsx")).toContain("awayCureLines(g.w, g.player, truckNo)");
    // The second tap, then paid: the loan goes on.
    setCash(w, c, cost.dueFd + 100);
    const x = cureTap(loanCure(w, loan.id)!, cureWords(w, loanCure(w, loan.id)!, n));
    expect(x.ask).toBe(`Pay ${up(cost.dueFd)} FD from cash to restore the loan on Truck ${truck.id}? Its weekly payments go on as before, and your credit record counts this payment as late.`);
    expect(x.go).toBe(`Pay ${up(cost.dueFd)} FD`);
    // The question stands while cash moves and still covers the sum, and closes when it doesn't.
    const ask = (fd: number) => {
      setCash(w, c, fd);
      return cureTap(loanCure(w, loan.id)!, cureWords(w, loanCure(w, loan.id)!, n));
    };
    expect(ask(cost.dueFd + 900).sig).toBe(x.sig);
    expect(ask(cost.dueFd - 5).sig).not.toBe(x.sig);
    setCash(w, c, cost.dueFd + 100);
    // Nothing is offered while the company winds up: the engine takes no such order then.
    c.liquidatingSince = dayOf(w.t, w.cfg);
    expect(loanCure(w, loan.id)).toBeNull();
    c.liquidatingSince = null;
    // The answer stands under the loan that goes on, as its row in default is gone.
    expect(finance).toContain('{l.kind === "purchase" ? orders.note(`cure-${l.id}`) : null}');
    expect(g.act({ type: "cure_loan", loanId: loan.id }).ok).toBe(true);
    expect(loan.status).toBe("active");
    expect(loanCure(w, loan.id)).toBeNull();
    // The refusal's game day, dated as the page dates days.
    const why = `the day to restore this loan, day ${e.byDay}, has passed`;
    expect(datedReason(why)).toBe(`the day to restore this loan, ${weekdayDate(e.byDay)}, has passed`);
    expect(src("state.ts")).toContain('case "cure_loan": {');
    // After the day: today's lines.
    loan.status = "defaulted";
    loan.cureByDay = dayOf(w.t, w.cfg) - 1;
    expect(loanCure(w, loan.id)).toBeNull();
    expect(loanTakeLine(w, defaultedLoans(w, c).find((l) => l.id === loan.id)!, n)).toBe(PENDING.loanTakeDelivery(truck.id, weekdayDate(nextWeeklyCheckDay(w))));
  }, 240_000);

  it("the guide says the week, what it costs from the config, the late mark and what happens otherwise", async () => {
    const { w } = await world(3106);
    const k = w.cfg.equipmentFinance.purchase;
    expect(k.cure?.enabled).toBe(true);
    const html = guidePages(w.cfg).map((p) => p.html).join("\n");
    const said = cureSentence(k.missedToDefault, k.cure!.lateFeeShare, k.seizeAtDelivery === true);
    expect(html).toContain(said);
    expect(said).toContain(`a late fee of ${Math.round(k.cure!.lateFeeShare * 100)}% of it`);
    expect(said).toContain("your credit record counts that payment as late.");
    expect(said).toContain("until the next weekly check");
    expect(said).toContain("If you don't, the lender takes the truck. If the truck is idle or parked at a hub, that happens at that check. Otherwise it happens the next time the truck delivers, once that load is paid.");
    expect(cureSentence(2, 0.05, false)).toContain("Otherwise it happens at the first weekly check that finds it there.");
    expect(cureSentence(2, 0.08, false)).toContain("a late fee of 8% of it");
  }, 120_000);
});

describe("page batch P31, item B: five figures read from the engine", () => {
  it("the lease's cap, what taking needs, the hand-back's cost, the other offers' bonuses and the hand bid's floor", async () => {
    const { w, c } = await world(3107);
    const lessor = w.companies.find((x) => !x.human && x.role === "carrier" && x.liquidatingSince === null && w.trucksByCompany.get(x.id)!.some((t) => t.lease === "owned" && t.status === "idle" && !loanOnTruck(w, t.id)))!;
    lessor.human = true;
    const truck = w.trucksByCompany.get(lessor.id)!.find((t) => t.lease === "owned" && t.status === "idle" && !loanOnTruck(w, t.id))!;
    expect(leaseRentCap(w, lessor, truck)!.capFd).toBe(Math.floor(maxLeaseRent(w, truck).capFd + 0.005));
    expect(leaseRentCap(w, lessor, truck)!.valueFd).toBe(maxLeaseRent(w, truck).valueFd);
    const rent = w.cfg.assets.playerLeases.weeklyFdRange[0];
    expect(offerLease(w, lessor, truck, rent, 3)).toBeNull();
    const offer = w.leaseOffers.at(-1)!;
    expect(leaseTakeNeed(w, c, offer)!.needFd).toBe(leaseTakeNeedFd(w, offer));
    setCash(w, c, 50_000);
    expect(takeLease(w, c, offer)).toBeNull();
    expect(leaseBackCost(w, c, truck)!.owedFd).toBe(leaseTermLeftFd(truck, dayOf(w.t, w.cfg)));
    for (const f of ["leaseui.ts"]) expect(src(f)).not.toContain("Math.ceil((t.leaseMinUntilDay");
    expect(src("sitsui.ts")).toContain("const owedFd = leaseTermLeftFd(t, today);");
    // Two poach offers: the other's bonus is the engine's.
    const others = w.staff.filter((x) => x.kind === "dispatcher" && x.status === "employed" && x.companyId !== c.id && !x.owner && !x.offer).slice(0, 2);
    expect(others.length).toBe(2);
    others[0]!.offer = { companyId: c.id, pay: Math.max(payFloor(w, others[0]!, c), others[0]!.pay * 1.5), truckId: 0, day: dayOf(w.t, w.cfg) };
    const bonus = poachBonusOf(w, c, others[1]!, Math.max(payFloor(w, others[1]!, c), others[1]!.pay * 1.5))!;
    expect(bonus.othersFd).toBe(openBonusesOf(w, c, others[1]!));
    expect(bonus.othersFd).toBeGreaterThan(0);
    // The hand bid's floor: the engine's, rounded up to the cent.
    const l = [...w.loads.values()].find((x): x is Load => x.status === "open" && x.bookNow > 0 && x.brokerId === null)!;
    expect(handBidFloorBlock(w, c, l, 0)).not.toBeNull();
    expect(bidFloorOf(w, c, l)).toBe(centUp(handBidFloorFd(w, c, l)));
  }, 120_000);
});

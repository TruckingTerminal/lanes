import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  centUp,
  claimFd,
  companyAccount,
  dayOf,
  endPlayerLease,
  filesForOpening,
  handBidFloorBlock,
  holdsFd,
  leaseDepositFd,
  loanOnTruck,
  offerLease,
  offerStaff,
  ownFloor,
  payCompany,
  payFloor,
  roundT,
  signOnBonus,
  takeLease,
  truckValue,
  windUpFd,
  type Company,
  type GameEvent,
  type Load,
  type PurchaseLoan,
  type Truck,
  type World,
} from "@lanes/engine";
import { bidFiles, bidFloorOf, bidFloorWhy, bidRange, blockReason, laneFloorLine, localClosesFirst, localOpensT } from "../src/board.js";
import { PENDING } from "../src/copy-pending.js";
import { breakdown } from "../src/explain.js";
import { nextWeeklyCheckDay } from "../src/figures.js";
import { fdFull, weekdayDate } from "../src/format.js";
import { joinCompany, TestGame } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { datedReason, leaseBackCost, leaseBackShortLine, leaseRentCap, leaseTakeNeed, leaseTakeTap } from "../src/leaseui.js";
import { heldBackFor, heldRowLine, owedEventLine, type OwedEvent } from "../src/owedui.js";
import { windUpParts } from "../src/reserveui.js";
import { defaultedLoans, loanTakeLine } from "../src/ruleslines.js";
import { payFloorWords, poachBonusOf } from "../src/ui/panels/Staff.js";
import { claimRateLine, claimsAt } from "../src/windowsui.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P30: the page says and shows the rules of the next ruleset's engine parts 2 to 7, from the engine's own
 * figures and words: bills held back between companies, the wind-up's hand-in and the restart, the lease bounds, the hand
 * bid's floor, claims at the load's own claim rate, the pay floor and the sign-on bonus, and a load held for local carriers.
 */
const here = dirname(fileURLToPath(import.meta.url));
const src = (...p: string[]): string => readFileSync(join(here, "..", "src", ...p), "utf8");
const cashOf = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));
const setCash = (w: World, c: Company, fd: number): void => {
  const d = cashOf(w, c) - fd;
  if (d > 0) w.ledger.post(w.t, companyAccount(c.id), "sink:test", d, "test");
  else if (d < 0) w.ledger.post(w.t, "faucet:test", companyAccount(c.id), -d, "test");
};

async function world(seed = 3012): Promise<{ g: TestGame; w: World; c: Company; events: GameEvent[] }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Held Back Freight", "oo", "LAX")!;
  const events: GameEvent[] = [];
  g.onEvent((e) => events.push(e));
  return { g, w: g.w, c, events };
}

/** An open load on the board with a Book now, posted by no player. */
const openLoad = (w: World): Load => [...w.loads.values()].find((l) => l.status === "open" && l.bookNow > 0 && l.brokerId === null && l.latestPickupT !== undefined)!;

describe("page batch P30, item 1: the feed's words for bills held back, the wind-up's hand-in and the restart", () => {
  it("a bill a company can't pay in full is said to both sides, with what was paid and what is held back", async () => {
    const { w, c, events } = await world();
    const other = joinCompany(w, "test-payee", "Payee Freight", "LAX")!;
    setCash(w, c, 300);
    const truck = w.trucksByCompany.get(c.id)![0]!;
    const before = holdsFd(w, c.id);
    const paid = payCompany(w, c, other.id, 1_000, `lease:week:${truck.id}`);
    expect(paid).toBeCloseTo(before, 6); // all it held went; the rest is held back
    const held = events.filter((e): e is Extract<GameEvent, { kind: "heldBack" }> => e.kind === "heldBack");
    expect(held.length).toBe(2);
    const payer = owedEventLine(w, c.id, held.find((e) => e.companyId === c.id)!)!;
    const payee = owedEventLine(w, other.id, held.find((e) => e.companyId === other.id)!)!;
    expect(payer.cls).toBe("bad");
    expect(payee.cls).toBe("warn");
    for (const line of [payer.text, payee.text]) {
      expect(line).toContain("1,000");
      expect(line).toContain(fdFull(1_000 - paid));
      expect(line).not.toMatch(/\bowedAccount|co:owed|heldBack\b/);
    }
    expect(payer.text).toContain(other.name);
    expect(payee.text).toContain(c.name);
    // The feed passes all six kinds through these words.
    const main = src("main.tsx");
    for (const k of ["heldBack", "owedPaid", "owedLost", "owedForfeited", "windUpSettled", "restarted"]) expect(main).toContain(`"${k}"`);
    expect(main).toContain("owedEventLine(");
  }, 120_000);

  it("paid, lost and forfeited bills, the wind-up's hand-in (a zero part left out) and the restart", async () => {
    const { w, c } = await world();
    const ev = (e: OwedEvent) => owedEventLine(w, c.id, e)!;
    expect(ev({ kind: "owedPaid", companyId: c.id, payerId: 1, paidFd: 250, ref: "detention:7" }).cls).toBe("good");
    expect(ev({ kind: "owedLost", companyId: c.id, payerId: 1, lostFd: 80 }).text).toContain("80");
    expect(ev({ kind: "owedForfeited", companyId: c.id, payerId: 1, lostFd: 90 }).text).toContain("90");
    expect(ev({ kind: "windUpSettled", companyId: c.id, depositFd: 1_200, paperFd: 3_400 }).text).toBe(PENDING.windUpSettled("1,200", "3,400"));
    expect(PENDING.windUpSettled("1,200", "3,400")).toBe("The lessor's deposit of 1,200 FD and 3,400 FD of invoices owed to you went to your company's debts.");
    expect(ev({ kind: "windUpSettled", companyId: c.id, depositFd: 1_200, paperFd: 0 }).text).not.toContain("invoices");
    expect(ev({ kind: "windUpSettled", companyId: c.id, depositFd: 0, paperFd: 3_400 }).text).not.toContain("deposit");
    expect(owedEventLine(w, c.id, { kind: "windUpSettled", companyId: c.id, depositFd: 0, paperFd: 0 })).toBeNull();
    const restart = ev({ kind: "restarted", companyId: c.id, windUps: 2, waitedDays: 14, paperToFactorFd: 2_000 }).text;
    expect(restart).toContain("14 days");
    expect(restart).toContain("second liquidation");
    expect(restart).toContain("2,000 FD on invoices");
    expect(ev({ kind: "restarted", companyId: c.id, windUps: 1, waitedDays: 7, paperToFactorFd: 0 }).text).not.toContain("factor");
  }, 120_000);
});

describe("page batch P30, item 2: Money lists what is held back, each way", () => {
  it("rows by company with the sum and the oldest day, and a total; nothing when empty", async () => {
    const { w, c } = await world();
    const other = joinCompany(w, "test-payee", "Payee Freight", "LAX")!;
    expect(heldBackFor(w, c).owe).toEqual([]);
    setCash(w, c, 100);
    payCompany(w, c, other.id, 600, "detention:3");
    const mine = heldBackFor(w, c);
    expect(mine.owe.map((r) => r.companyId)).toEqual([other.id]);
    expect(mine.oweFd).toBeCloseTo(c.owedTo!.reduce((s, e) => s + e.fd, 0), 6);
    const theirs = heldBackFor(w, other);
    expect(theirs.owed.map((r) => r.companyId)).toEqual([c.id]);
    expect(theirs.owedFd).toBeCloseTo(mine.oweFd, 6);
    expect(heldRowLine(mine.owe[0]!)).toContain(weekdayDate(mine.owe[0]!.sinceDay));
    const money = src("ui", "panels", "Money.tsx");
    expect(money).toContain("<HeldBackCard c={c} />");
    expect(money).toContain("PENDING.heldTotal(");
  }, 120_000);
});

describe("page batch P30, item 3: the debt lines read the engine's wind-up figure, the lessor's deposit a row of its own", () => {
  it("the countdown's rows: cash, the Reserve, the lessor's deposit and the three together at windUpFd", async () => {
    const { w, c } = await world();
    const npc = w.trucksByCompany.get(c.id)!.find((t) => t.lease === "npc")!;
    npc.depositFd = 1_500;
    expect(leaseDepositFd(w, c)).toBe(1_500);
    const parts = windUpParts(w, c);
    expect(parts.depositFd).toBe(1_500);
    expect(parts.words).toBe(PENDING.windUpAll);
    const rows = breakdown(w, c, "guide.debtCountdown", {} as never)!.rows;
    expect(rows.map((r) => r.label)).toContain(PENDING.explainDepositRow);
    const together = rows.find((r) => r.label === `${PENDING.windUpAll} together`)!;
    expect(together.value).toContain(fdFull(Math.abs(windUpFd(w, c))));
    npc.depositFd = 0;
    expect(windUpParts(w, c).count).toBe(2);
    expect(breakdown(w, c, "guide.debtCountdown", {} as never)!.rows.map((r) => r.label)).not.toContain(PENDING.explainDepositRow);
  }, 120_000);
});

describe("page batch P30, item 4: a player's lease, offered, taken and handed back", () => {
  /** A person's company with an idle owned tractor (an NPC carrier's, made a person's for the test). */
  function lessorOf(w: World): { lessor: Company; truck: Truck } {
    const lessor = w.companies.find((x) => !x.human && x.role === "carrier" && x.liquidatingSince === null && w.trucksByCompany.get(x.id)!.some((t) => t.lease === "owned" && t.status === "idle" && !loanOnTruck(w, t.id)))!;
    lessor.human = true;
    return { lessor, truck: w.trucksByCompany.get(lessor.id)!.find((t) => t.lease === "owned" && t.status === "idle" && !loanOnTruck(w, t.id))! };
  }

  it("the rent's cap at the field is the engine's: over it refused in its words, at it taken", async () => {
    const { w } = await world();
    const { lessor, truck } = lessorOf(w);
    const cap = leaseRentCap(w, lessor, truck)!;
    expect(cap.valueFd).toBe(truckValue(w, { ...truck, trailerId: 0 }));
    expect(cap.line).toContain(fdFull(cap.capFd));
    const k = w.cfg.assets.playerLeases;
    if (cap.capFd + 1 <= k.weeklyFdRange[1]) {
      const why = offerLease(w, lessor, truck, cap.capFd + 1, 2)!;
      expect(why).toContain(`at most ${fdFull(cap.capFd)} FD`);
    }
    expect(offerLease(w, lessor, truck, Math.max(k.weeklyFdRange[0], Math.min(cap.capFd, k.weeklyFdRange[1])), 2)).toBeNull();
    const yard = src("ui", "panels", "Yard.tsx");
    expect(yard).toContain("leaseRentCap(w, c, t)");
    expect(yard).toContain("{cap.line}");
  }, 120_000);

  it("taking: two weeks' rent in hand said before the tap, the button shut short of it; handing back inside the term dated", async () => {
    const { w, c } = await world();
    const { lessor, truck } = lessorOf(w);
    const k = w.cfg.assets.playerLeases;
    const rent = Math.max(k.weeklyFdRange[0], Math.min(leaseRentCap(w, lessor, truck)!.capFd, k.weeklyFdRange[1]));
    expect(offerLease(w, lessor, truck, rent, 3)).toBeNull();
    const offer = w.leaseOffers.at(-1)!;
    setCash(w, c, rent); // under two weeks' rent
    const need = leaseTakeNeed(w, c, offer)!;
    expect(need.short).toBe(true);
    expect(need.needFd).toBe(k.takeWeeks * rent);
    const refused = takeLease(w, c, offer)!;
    expect(refused).toContain(`${fdFull(need.needFd)} FD`);
    expect(need.line).toContain(`${fdFull(need.needFd)} FD`);
    expect(src("ui", "panels", "Showroom.tsx")).toContain("need?.short === true ? (");
    setCash(w, c, need.needFd + 50_000);
    expect(leaseTakeNeed(w, c, offer)!.short).toBe(false);
    expect(takeLease(w, c, offer)).toBeNull();
    // Handing it back inside its term: the cost, what is held and the free day, as the engine refuses it.
    setCash(w, c, 10);
    const back = leaseBackCost(w, c, truck)!;
    expect(back.short).toBe(true);
    const why = endPlayerLease(w, truck);
    expect(typeof why).toBe("string");
    expect(why).toContain(`${fdFull(Math.ceil(back.owedFd - 0.005))} FD`);
    const dated = datedReason(why as string);
    expect(dated).toContain(weekdayDate(back.freeDay));
    expect(dated).not.toMatch(/\bday \d+\b/);
    expect(leaseBackShortLine(7, back)).toContain(weekdayDate(back.freeDay));
    expect(src("state.ts")).toContain("datedReason(");
  }, 120_000);
});

describe("page batch P30: Lease it asks once, with the term it binds the company to", () => {
  it("the rent, the weeks and their total, the free day, the hand-back's cost and what is held; shut when short", async () => {
    const { w, c } = await world();
    const lessor = w.companies.find((x) => !x.human && x.role === "carrier" && x.liquidatingSince === null && w.trucksByCompany.get(x.id)!.some((t) => t.lease === "owned" && t.status === "idle" && !loanOnTruck(w, t.id)))!;
    const truck = w.trucksByCompany.get(lessor.id)!.find((t) => t.lease === "owned" && t.status === "idle" && !loanOnTruck(w, t.id))!;
    const k = w.cfg.assets.playerLeases;
    const rent = k.weeklyFdRange[0];
    expect(offerLease(w, lessor, truck, rent, 3)).toBeNull();
    const offer = w.leaseOffers.at(-1)!;
    setCash(w, c, 50_000);
    const x = leaseTakeTap(w, c, offer);
    const free = weekdayDate(dayOf(w.t, w.cfg) + 21);
    expect(x.ask).toBe(PENDING.leaseTakeAsk(fdFull(rent), 3, fdFull(rent * 3), free, fdFull(Math.floor(holdsFd(w, c.id) + 0.005))));
    expect(x.ask).toBe(`Lease this tractor at ${fdFull(rent)} FD a week for at least 3 weeks: ${fdFull(rent * 3)} FD in all. You can hand it back for free starting ${free}. Handing it back before then costs the rest of the term. You have ${fdFull(Math.floor(holdsFd(w, c.id) + 0.005))} FD.`);
    expect(x.go).toBe("Lease it");
    // The ask stands while the offer, the rent, the weeks and what is held stand.
    const sig = x.sig;
    setCash(w, c, 40_000);
    expect(leaseTakeTap(w, c, offer).sig).not.toBe(sig);
    // The engine's own free day once taken.
    expect(takeLease(w, c, offer)).toBeNull();
    expect(weekdayDate(truck.leaseMinUntilDay)).toBe(free);
    // Where the bounds don't bind the company: the rent, the weeks, the total and the day, no holdings.
    const bot = w.companies.find((y) => !y.human && y.role === "carrier" && y.id !== lessor.id)!;
    expect(leaseTakeTap(w, bot, offer).ask).not.toContain("You have");
    expect(leaseTakeTap(w, bot, offer).ask).toContain(`${fdFull(rent * 3)} FD in all`);
    // Short of two weeks' rent, the button stays shut, the line beside it.
    const show = src("ui", "panels", "Showroom.tsx");
    expect(show).toContain("need?.short === true ? (");
    expect(show).toContain('<Btn sm disabled help="shop.leaseTake" shut={need.line}>');
    expect(show).toContain("x={leaseTakeTap(w, me(), o)}");
  }, 120_000);
});

describe("page batch P30: a player brokerage's floor in the dispatcher's words", () => {
  it("the won't and no-bid lines", () => {
    expect(PENDING.wontOwnFloor).toBe("a player's brokerage posted it, and the bid would be under the lane's floor, the least it has to pay you");
    expect(PENDING.didNoBidOwnFloor).toBe("Players' brokerages posted the loads in reach, and your bids would be under the lane's floor, the least they have to pay you");
    expect(PENDING.heldYouOweNote).toContain("as your cash and the Reserve climb back to zero.");
  });
});

describe("page batch P30, item 5: the hand bid's floor", () => {
  it("the field takes no less than half of Book now for a person's company, said in the engine's words", async () => {
    const { w, c } = await world();
    const l = openLoad(w);
    const floor = centUp(0.5 * l.bookNow);
    expect(bidFloorOf(w, c, l)).toBe(floor);
    expect(bidFloorWhy(w, c, l, floor - 0.01)).toBe(handBidFloorBlock(w, c, l, floor - 0.01));
    expect(bidFloorWhy(w, c, l, floor - 0.01)).toContain(`${floor.toFixed(2)}/mi`);
    expect(bidFloorWhy(w, c, l, floor)).toBeNull();
    const [lo, hi] = bidRange(w, l, 0, c);
    expect(lo).toBe(Math.min(hi, floor));
    // The break-even and loss lines stand; BID shuts under the floor.
    const board = src("ui", "panels", "Board.tsx");
    expect(board).toContain("floorWhy !== null");
    expect(board).toContain("bidFloorWhy(w, me(), l, liveBid)");
    // Left under the floor, the field says why beside BID, as over the ceiling.
    expect(board).toContain("else if (under) setNote({ text: under, bad: true });");
    expect(src("ui", "panels", "Loads.tsx")).toContain("bidFloorWhy(w, me(), l, rate)");
  }, 120_000);

  it("a load another player's brokerage posted says its floor before the tap", async () => {
    const { w, c } = await world();
    const broker = joinCompany(w, "test-broker", "Other Brokerage", "LAX")!;
    const l = openLoad(w);
    l.brokerId = broker.id;
    const line = laneFloorLine(w, c, l)!;
    expect(line).toBe(`A load from another player's brokerage has to pay at least the lane's floor of ${centUp(ownFloor(w, l)).toFixed(2)}/mi.`);
    expect(bidFloorOf(w, c, l)).toBe(Math.max(centUp(0.5 * l.bookNow), centUp(ownFloor(w, l))));
    expect(src("ui", "panels", "Board.tsx")).toContain("laneFloorLine(w, me(), l)");
    l.brokerId = null;
    expect(laneFloorLine(w, c, l)).toBeNull();
  }, 120_000);
});

describe("page batch P30, item 6: claims at the load's own claim rate", () => {
  it("a load won under Book now has its claims priced on Book now, as the engine charges them", async () => {
    const { w, c } = await world();
    const l = openLoad(w);
    l.status = "assigned";
    l.carrierId = c.id;
    l.clearedRate = 1.2;
    l.claimRate = 2.4;
    const k = w.cfg.windows;
    const cl = claimsAt(w, l);
    expect(cl.noShowFd).toBeCloseTo(claimFd(l, k.noShowClaimShare), 6);
    expect(cl.noShowFd).toBeCloseTo(k.noShowClaimShare * 2.4 * l.miles, 6);
    expect(cl.releaseEarlyFd).toBeCloseTo(claimFd(l, k.cancelClaimShare.early), 6);
    expect(claimRateLine(l)).toBe(PENDING.claimOnBookNow("2.40"));
    const rows = breakdown(w, c, "claim.noShow", { loadId: l.id } as never)!;
    expect(rows.rows[0]!.label).toBe(PENDING.explainClaimBookNow);
    delete l.claimRate;
    expect(claimsAt(w, l).noShowFd).toBeCloseTo(k.noShowClaimShare * 1.2 * l.miles, 6);
    expect(claimRateLine(l)).toBeNull();
    for (const f of [src("limitsui.ts"), src("windowsui.ts"), src("ui", "panels", "Fleet.tsx")]) expect(f).not.toMatch(/claimsAt\(w, (\w+), \1\.clearedRate\)/);
  }, 120_000);
});

describe("page batch P30, item 7: the pay floor for every kind of staff and the poach's sign-on bonus", () => {
  it("a dispatcher's least pay at a person's company, in their pay's unit; the offer's bonus, the other offers and what's held", async () => {
    const { w, c } = await world();
    const s = w.staff.find((x) => x.kind === "dispatcher" && x.status === "employed" && x.companyId !== c.id && !x.owner && !x.offer)!;
    expect(s).toBeDefined();
    const floor = payFloor(w, s, c);
    expect(floor).toBeGreaterThan(0);
    expect(payFloorWords(w, c, s)).toContain("The least you can pay is ");
    expect(offerStaff(w, c, s, floor * 0.9, 0)).toContain("below the pay floor");
    setCash(w, c, 0);
    const pay = Math.max(floor, s.pay * 2);
    const bonus = poachBonusOf(w, c, s, pay)!;
    expect(bonus.bonusFd).toBeCloseTo(signOnBonus(w, s, pay), 6);
    expect(bonus.short).toBe(true);
    const why = offerStaff(w, c, s, pay, 0)!;
    expect(why).toContain(`${fdFull(Math.ceil(bonus.bonusFd - 0.005))} FD is due when ${s.name} moves`);
    expect(bonus.line).toMatch(new RegExp(`^You'll owe a sign-on bonus of ${fdFull(Math.ceil(bonus.bonusFd - 0.005))} FD( \\([^)]+\\))? when ${s.name} moves`));
    expect(src("ui", "panels", "Staff.tsx")).toContain("min={floorMin(s)}");
  }, 120_000);
});

describe("page batch P30, item 8: the guide and the screens say the rules as they stand", () => {
  it("the hand bid's floor, a tender's acceptance, deferred maintenance, the pay floor, the bonus and the loan's take", async () => {
    const { w, c } = await world();
    const html = guidePages(w.cfg).map((p) => p.html).join("\n");
    expect(html).toContain("A bid you place by hand has to be at least half of the load's Book now");
    expect(html).toContain("A tender counts as accepted once the booking goes through");
    expect(html).toContain("If you switch to deferred maintenance during a week, or end any day of it on deferred");
    expect(html).toContain("you can't pay or offer a driver, a dispatcher or a manager less than");
    expect(html).toContain("the offer lapses");
    expect(html).toContain("the next time the truck delivers, once that load is paid");
    expect(html).toContain("as the payer climbs back out of the red");
    const t = w.trucksByCompany.get(c.id)![0]!;
    const loan: PurchaseLoan = { id: w.purchaseLoans.length + 1, borrowerId: c.id, orderId: 0, truckId: t.id, originalFd: 20_000, principalFd: 20_000, weeklyRate: 0.003, termWeeks: 104, stakeFd: 0, missed: 2, status: "defaulted" };
    w.purchaseLoans.push(loan);
    expect(loanTakeLine(w, defaultedLoans(w, c)[0]!, (id) => id)).toBe(PENDING.loanTakeDelivery(t.id, weekdayDate(nextWeeklyCheckDay(w))));
  }, 120_000);
});

describe("page batch P30, item 9: a load held for local carriers opens to everyone at the engine's round", () => {
  /** An open load the company may bid on once the hold ends: not local, no other wall. */
  function held(w: World, c: Company, rounds: number): Load {
    const l = openLoad(w);
    l.vet = 0;
    l.hot = 0;
    l.tenderedTo = 0;
    l.localUntilRound = w.round + rounds;
    c.localBanUntilDay = 1e9; // never local
    l.latestPickupT = roundT(w, l.localUntilRound + 1) + 6 * 60;
    return l;
  }

  it("the hour said is the round after the hold's last, read from the hold", async () => {
    const { w, c } = await world();
    const truck = w.trucksByCompany.get(c.id)![0]!;
    const l = held(w, c, 2);
    const t = localOpensT(w, l);
    expect(t).toBe(roundT(w, w.round + 3));
    const hh = `${String(Math.floor((t % w.cfg.time.gameMinutesPerDay) / 60)).padStart(2, "0")}:00`;
    expect(blockReason(w, c, truck, l)).toContain(hh);
    // In the hold's last round the bid is filed for that round, the hour from the same hold.
    l.localUntilRound = w.round;
    l.latestPickupT = roundT(w, w.round + 1) + 6 * 60;
    expect(filesForOpening(w, c, l)).toBe(true);
    expect(bidFiles(w, c, truck, l)).toBe(true);
    expect(src("ui", "panels", "Board.tsx")).toContain("PENDING_RULES.bidFilesFor(localOpensWords(w, l))");
  }, 120_000);

  it("no bid is offered a visitor when the pickup closes before that round", async () => {
    const { w, c } = await world();
    const truck = w.trucksByCompany.get(c.id)![0]!;
    const l = held(w, c, 0);
    expect(localClosesFirst(w, l)).toBe(false);
    l.latestPickupT = localOpensT(w, l) - 1;
    expect(localClosesFirst(w, l)).toBe(true);
    expect(filesForOpening(w, c, l)).toBe(true); // the engine would file it, and the round gives the load up first
    expect(bidFiles(w, c, truck, l)).toBe(false);
    expect(blockReason(w, c, truck, l)).toContain("won't open to everyone");
    l.localUntilRound = 0;
    expect(localClosesFirst(w, l)).toBe(false);
  }, 120_000);
});

import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, COMMODITIES, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import {
  addTruck,
  applyAction,
  capitalCallBackOf,
  companyAccount,
  contractStakeAccount,
  createWorld,
  formCompany,
  loanFloorFd,
  loanHoldBlock,
  loanStakeAccount,
  partnerOf,
  payOffCost,
  placeMiles,
  restart,
  seatDriver,
  startLiquidation,
  tenderReleaseCost,
  tradeInLoanBlock,
  truckValue,
  type Company,
  type Contract,
  type GameEvent,
  type Load,
  type PurchaseLoan,
  type Truck,
  type World,
} from "@lanes/engine";
import { watchBooks, openMonth, lineOf } from "../src/books.js";
import { sell as sellLines } from "../src/confirmspecs.js";
import { PENDING } from "../src/copy-pending.js";
import { nextWeeklyCheckDay } from "../src/figures.js";
import { fdFull, pct, weekdayDate } from "../src/format.js";
import { GAME_CONFIG } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { equipmentFinanceLends, lenderHoldsSentence } from "../src/guide/growth.js";
import { loanAnchor, loanHeld, payOffOf, payOffRefusal, payOffWords, pricePath, sellPlan, tradeInHeld } from "../src/loanholdui.js";
import { callBackSheetLine, liquidatingCallBackLine, owedEventLine } from "../src/owedui.js";
import { firstLoadLocked, tabLocked } from "../src/tutorial.js";
import { deferredConfirmLine, deferredWeekLine } from "../src/ruleslines.js";
import { refusalWords, S, truckNo } from "../src/state.js";
import { callLines } from "../src/ui/MonthReport.js";
import { payOffTap } from "../src/ui/panels/Finance.js";
import { claimsAt, currentRelease, releaseCard, releaseCurrentCard, tenderReleaseLines } from "../src/windowsui.js";

/**
 * Page batch P32: a truck with a loan on it is the lender's until it is paid off (equipmentFinance.lenderHoldsTruck); an
 * accepted tender released, or not picked up, counts as refused (contracts.releaseCountsRefused); a switch to deferred
 * maintenance marks the week (safety.maintenance.deferredAnyDay); capital moved to the owner's other company is called
 * back at a restart (insolvency.capitalCallBack). Each with its switch off says what the page said before.
 */
const here = dirname(fileURLToPath(import.meta.url));
const src = (...p: string[]): string => readFileSync(join(here, "..", "src", ...p), "utf8");

// The page's own config, breakdowns off and the unlock ladder off, as the engine's tests of these rules run.
const ON: EconomyConfig = {
  ...GAME_CONFIG,
  breakdowns: { ...GAME_CONFIG.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...GAME_CONFIG.unlockLadder, enabled: false, beta: { ...GAME_CONFIG.unlockLadder.beta, enabled: false } },
};
const HOLD_OFF = applyLevers(ON, { "equipmentFinance.lenderHoldsTruck": false });
const RELEASE_OFF = applyLevers(ON, { "contracts.releaseCountsRefused": false });
const DEFER_OFF = applyLevers(ON, { "safety.maintenance.deferredAnyDay": false });
const CALL_OFF = applyLevers(ON, { "insolvency.capitalCallBack.enabled": false });
const net = buildNetwork(hubs, ON);
const DAY = ON.time.gameMinutesPerDay;
const DAL = net.hubs.findIndex((h) => h.id === "DAL");
const lane = net.lanes.find((l) => l.origin === DAL && l.miles > 300 && l.miles < 600)!;
const DRY = COMMODITIES.findIndex((c) => c.equipment === "van" && c.spoilHours === null);

const world = (cfg: EconomyConfig = ON, seed = 7): World => createWorld({ cfg, net, feeds: neutralFeeds, seed });
const TOWN = (() => {
  const w = world();
  const home = PLACE_OF_HUB[DAL]!;
  return net.places.map((_, i) => i).find((i) => placeMiles(w, home, i) >= 40 && placeMiles(w, home, i) <= 80)!;
})();
const cash = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));
function setCash(w: World, c: Company, fd: number): void {
  const d = Math.round((fd - cash(w, c)) * 100) / 100;
  if (d > 0) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), d, "test");
  else if (d < 0) w.ledger.post(w.t, companyAccount(c.id), "sink:fines", -d, "test");
}
const n = (id: number): number => id;

/** A person's carrier at Dallas with an idle crewed owned van (a bot's with `human` false). */
function carrier(w: World, name: string, human = true): { c: Company; truck: Truck } {
  const c = formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human });
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  const truck = addTruck(w, c, "owned", "workhorse", "van");
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  return { c, truck };
}

/** A purchase loan of `fd` on the truck, as the lender writes one, with a stake of `stakeFd` locked. */
function purchaseLoan(w: World, c: Company, truck: Truck, fd: number, stakeFd = 0, status: PurchaseLoan["status"] = "active"): PurchaseLoan {
  const loan: PurchaseLoan = { id: w.purchaseLoans.length + 1, borrowerId: c.id, orderId: 0, truckId: truck.id, originalFd: fd, principalFd: fd, weeklyRate: 0.004, termWeeks: 52, stakeFd, missed: status === "defaulted" ? 2 : 0, status };
  w.purchaseLoans.push(loan);
  if (stakeFd > 0) w.ledger.post(w.t, "faucet:starting_grant", loanStakeAccount(loan.id), stakeFd, "test");
  return loan;
}

// --- A. A truck with a loan on it ----------------------------------------------------------------------------------

describe("page batch P32, item A: a truck with a loan on it is the lender's until it is paid off", () => {
  it("Scrap, Offer for lease and Trade in are shut with the engine's sentences, and the link opens Finance at the loan", () => {
    const w = world();
    const { c, truck } = carrier(w, "Held Freight");
    expect(loanHeld(w, truck)).toBeNull();
    const loan = purchaseLoan(w, c, truck, 40_000);
    const said = loanHoldBlock(w, c.id, truck)!;
    expect(said).toBe(`Truck ${truck.id} has a loan on it: the lender holds it until the loan is paid off.`);
    expect(loanHeld(w, truck)).toBe(said);
    expect(applyAction(w, c.id, { type: "scrap_truck", truckId: truck.id })).toEqual({ ok: false, reason: said });
    expect(applyAction(w, c.id, { type: "offer_lease", truckId: truck.id, weeklyFd: ON.assets.playerLeases.weeklyFdRange[0], minWeeks: 4 })).toEqual({ ok: false, reason: said });
    const yard = src("ui", "panels", "Yard.tsx");
    expect(yard).toContain('<Btn act="scrap_truck" danger disabled={held !== null}');
    expect(yard).toContain('aria-label="Weekly lease price" disabled={held !== null} />');
    expect(yard).toContain("            disabled={held !== null}\n            onClick={() =>");
    expect(yard).toContain('<span class="small muted loanheld">{held}</span>');
    expect(yard).toContain('{cap && held === null ? <p class="small muted leasecap">{cap.line}</p> : null}'); // no rent to set
    expect(yard).toContain("onClick={() => openFinanceAt(loanAnchor(w, t.id))}");
    expect(PENDING.loanHeldLink).toBe("See the loan");
    // The link's target: the loan's own row on Finance.
    expect(loanAnchor(w, truck.id)).toBe(`fin-loan-purchase-${loan.id}`);
    const finance = src("ui", "panels", "Finance.tsx");
    expect(finance).toContain('<div key={`${l.kind}-${l.id}`} id={loanRowId(l.kind, l.id)} class="stack">');
    expect(finance).toContain('<p class="bad small" id={loanRowId(l.kind, l.id)}>');
    // Trade in: an offer short of what the loans owe is shut with the engine's sentence; one that covers them is not.
    expect(tradeInHeld(w, truck, 30_000)).toBe(tradeInLoanBlock(w, c.id, truck, 30_000));
    expect(tradeInHeld(w, truck, 30_000)).toBe(`The trade-in offer, 30,000 FD, doesn't cover the 40,000 FD owed on Truck ${truck.id}'s loans.`);
    expect(tradeInHeld(w, truck, 40_000)).toBeNull();
    expect(yard).toContain('<Btn act="trade_in" disabled={tradeHeld !== null} onClick={(ev) => {');
    expect(yard).toContain('{tradeHeld ? <span class="small muted tradeheld">{tradeHeld}</span> : null}');
    // The switch off: nothing shut.
    w.cfg = HOLD_OFF;
    expect(loanHeld(w, truck)).toBeNull();
    expect(tradeInHeld(w, truck, 30_000)).toBeNull();
  });

  it("the engine's sentences name the truck by the player's number, on the card and in a refusal", () => {
    const w = world();
    const first = carrier(w, "First Freight");
    addTruck(w, first.c, "owned", "workhorse", "van");
    const { c, truck } = carrier(w, "Numbered Freight");
    const loan = purchaseLoan(w, c, truck, 40_000);
    expect(truck.id).toBe(3); // the company's first truck, the world's third
    expect(loanHeld(w, truck)).toBe("Truck 1 has a loan on it: the lender holds it until the loan is paid off.");
    expect(tradeInHeld(w, truck, 30_000)).toBe("The trade-in offer, 30,000 FD, doesn't cover the 40,000 FD owed on Truck 1's loans.");
    S.game = { w } as never;
    try {
      expect(truckNo(truck.id)).toBe(1);
      expect(refusalWords((applyAction(w, c.id, { type: "scrap_truck", truckId: truck.id }) as { reason: string }).reason)).toBe(loanHeld(w, truck));
      const value = truckValue(w, truck);
      expect(refusalWords((applyAction(w, c.id, { type: "list_truck", truckId: truck.id, askFd: value, floorFd: 1_000, stepFd: 0 }) as { reason: string }).reason)).toContain("FD owed on Truck 1's loans.");
      expect(refusalWords("no such loan")).toBe("No such loan");
    } finally {
      S.game = null;
    }
    expect(refusalWords("its truck isn't delivered yet")).toBe("Its truck isn't delivered yet");
    expect(src("main.tsx")).toContain("datedReason(truckWords(");
    expect(loan.status).toBe("active");
  });

  it("Sell lists at a floor the engine takes: the loans' floor in whole FD where it is over 60%, 60% with none; shut when the value is under it", () => {
    const w = world();
    const { c, truck } = carrier(w, "Selling Freight");
    const second = addTruck(w, c, "owned", "workhorse", "van");
    const value = truckValue(w, truck);
    const fee = ON.usedMarket.feePct;
    // No loan: 60% as before.
    expect(sellPlan(w, second, truckValue(w, second), second.id)).toEqual({ floorFd: truckValue(w, second) * 0.6, loanFloorFd: 0, shut: null });
    // A loan whose floor is 80% of the value.
    purchaseLoan(w, c, truck, Math.round(value * 0.8 * (1 - fee)));
    const lf = loanFloorFd(w, c.id, truck);
    expect(lf).toBeGreaterThan(value * 0.6);
    const plan = sellPlan(w, truck, value, n(truck.id));
    expect(plan.floorFd).toBe(Math.ceil(lf - 0.005));
    expect(plan.loanFloorFd).toBe(plan.floorFd);
    expect(plan.shut).toBeNull();
    // The confirmation says that floor and the week the cut reaches its lowest over it.
    const step = value * 0.05;
    const weeks = Math.floor((value - plan.floorFd) / step + 1e-9);
    const low = fdFull(value - weeks * step);
    const lines = sellLines(w, truck, truck.id, value, 0.6, 0.05, plan.loanFloorFd);
    expect(lines.does).toContain(PENDING.sellPathLoan("5%", low, weeks, fdFull(plan.floorFd)));
    expect(lines.does).toContain(PENDING.sellEnd(low));
    expect(pricePath(value, plan.floorFd, step).weeks).toBe(weeks);
    expect(fdFull(pricePath(value, plan.floorFd, step).lowFd)).toBe(low);
    expect(pricePath(100, 96, 5)).toEqual({ weeks: 0, lowFd: 100 });
    expect(PENDING.sellListed("58,000", "52,200")).toBe("Listed at 58,000 FD; the price drops 5% a week, down to 52,200 FD at the lowest");
    expect(PENDING.sellListed("58,000", null)).toBe("Listed at 58,000 FD; the price doesn't drop");
    expect(PENDING.sellPathLoan("5%", "10,000", 3, "9,500")).toBe("The price drops 5% a week, down to 10,000 FD in week 3. It won't go below its floor of 9,500 FD, which covers what you owe on the truck's loans after the market's fee.");
    // The engine takes the floor, and refuses a whole FD under it.
    const under = applyAction(w, c.id, { type: "list_truck", truckId: truck.id, askFd: value, floorFd: plan.floorFd - 1, stepFd: step });
    expect(under.ok).toBe(false);
    expect(applyAction(w, c.id, { type: "list_truck", truckId: truck.id, askFd: value, floorFd: plan.floorFd, stepFd: step })).toEqual({ ok: true });
    expect(w.listings.at(-1)).toMatchObject({ truckId: truck.id, floorFd: plan.floorFd });
    // The page's one caller that lists a truck sends the plan's floor.
    const fleet = src("ui", "panels", "Fleet.tsx");
    expect(fleet).toContain("floorFd: plan.floorFd, stepFd: value * 0.05");
    expect(fleet).toContain("disabled={plan.shut !== null}");
    expect(src("ui", "panels", "Fleet.tsx").match(/type: "list_truck"/g)).toHaveLength(1);
    // A loan over what a sale at the value brings: shut, with what the loans owe and what the sale brings.
    const third = addTruck(w, c, "owned", "workhorse", "van");
    const v3 = truckValue(w, third);
    purchaseLoan(w, c, third, Math.round(v3));
    const shut = sellPlan(w, third, v3, 7)!;
    expect(shut.shut).toBe(PENDING.sellShutLoan(7, fdFull(Math.round(v3)), fdFull(Math.round(v3)), fdFull(Math.floor(v3 * (1 - fee) + 0.005))));
    expect(shut.shut).toContain("can't be sold yet. You owe ");
    // The switch off: 60% as before.
    w.cfg = HOLD_OFF;
    expect(sellPlan(w, third, v3, 7)).toEqual({ floorFd: v3 * 0.6, loanFloorFd: 0, shut: null });
    expect(sellLines(w, third, 7, v3).does).toContain(PENDING.sellPath("5%", "60%", fdFull(v3 * 0.6), 8));
  });

  it("pay off early: the sum and the stake are payOffCost's, shut while cash is short, and the loan is gone after", () => {
    const w = world();
    const { c, truck } = carrier(w, "Paying Freight");
    const loan = purchaseLoan(w, c, truck, 30_000, 1_500);
    const cost = payOffCost(w, loan);
    const x = payOffOf(w, loan.id)!;
    expect(x).toMatchObject({ loanId: loan.id, truckId: truck.id, dueFd: cost.dueFd, stakeFd: cost.stakeFd, frees: true });
    const v = payOffWords(x);
    const sum = fdFull(Math.ceil(cost.dueFd - 0.005));
    expect(v).toEqual({ sum, stake: "1,500", more: null });
    expect(PENDING.payOffLine(v.sum, v.stake, truck.id)).toBe(`Paying it off now takes ${sum} FD from cash: the balance and a week's interest. Your 1,500 FD stake comes back to you. After that, you can lease out or scrap Truck ${truck.id}.`);
    // Another loan on the truck: it isn't free yet, and the line and the answer don't say it is.
    w.finance.loans.push({ id: 1, borrowerId: c.id, truckId: truck.id, originalFd: 5_000, principalFd: 5_000, missed: 0, status: "active" });
    expect(payOffOf(w, loan.id)!.frees).toBe(false);
    w.finance.loans.pop();
    expect(PENDING.payOffLine("30,120", null, 2, false)).toBe("Paying it off now takes 30,120 FD from cash: the balance and a week's interest.");
    expect([PENDING.payOffDone(2), PENDING.payOffDone(2, false)]).toEqual(["Loan paid off: the lender no longer holds Truck 2.", "Loan paid off. Truck 2 still has another loan on it."]);
    const tap = payOffTap(x, v, truck.id);
    expect(tap.ask).toBe(`Pay ${sum} FD from cash to pay off the loan on Truck ${truck.id}? Its 1,500 FD stake comes back to you.`);
    expect(tap.go).toBe(`Pay ${sum} FD`);
    const finance = src("ui", "panels", "Finance.tsx");
    expect(finance).toContain('{ type: "pay_off_loan", loanId }');
    expect(finance).toContain('<Btn act="pay_off_loan" disabled={v.more !== null} help="finance.payOff" shut={v.more ? PENDING.cureShort(v.more) : null} onClick={tap}>');
    expect(finance).toContain("{orders.label(key, FINANCE.payOff(v.sum))}");
    // Short: how much more, and the engine's refusal.
    setCash(w, c, 1_000);
    const short = payOffWords(payOffOf(w, loan.id)!);
    expect(short.more).toBe(fdFull(Math.ceil(payOffCost(w, loan).dueFd - 1_000 - 0.005)));
    expect(PENDING.cureShort(short.more!)).toBe(`You need ${short.more} FD more.`);
    const refused = applyAction(w, c.id, { type: "pay_off_loan", loanId: loan.id });
    expect(refused.ok).toBe(false);
    expect(payOffRefusal((refused as { reason: string }).reason)).toBe((refused as { reason: string }).reason);
    // In default, on order, in a wind-up: no row (the default's own row stands); the engine's refusals in a player's words.
    loan.status = "defaulted";
    expect(payOffOf(w, loan.id)).toBeNull();
    expect(payOffRefusal((applyAction(w, c.id, { type: "pay_off_loan", loanId: loan.id }) as { reason: string }).reason)).toBe(PENDING.payOffDefaulted);
    expect(PENDING.loanDefaulted(2, "purchase loan", "30,000")).toBe("Truck 2 · purchase loan · in default · 30,000 FD owed · no more payments are taken");
    loan.status = "active";
    loan.truckId = 0;
    expect(payOffOf(w, loan.id)).toBeNull();
    expect(payOffRefusal((applyAction(w, c.id, { type: "pay_off_loan", loanId: loan.id }) as { reason: string }).reason)).toBe(PENDING.payOffOnOrder);
    loan.truckId = truck.id;
    expect(payOffRefusal("no such loan")).toBe(PENDING.payOffGone);
    expect(payOffRefusal("the lender takes a loan's payments weekly")).toBe(PENDING.payOffWeekly);
    expect(payOffRefusal("the company is being liquidated")).toBe(PENDING.payOffWinding);
    expect(src("main.tsx")).toContain('r.a.type === "pay_off_loan" ? payOffRefusal(res.reason) : res.reason');
    expect(src("state.ts")).toContain('case "pay_off_loan": {');
    // Paid: the loan is gone, the stake back, the truck free.
    setCash(w, c, 50_000);
    const due = payOffCost(w, loan).dueFd;
    expect(applyAction(w, c.id, { type: "pay_off_loan", loanId: loan.id })).toEqual({ ok: true });
    expect(loan.status).toBe("repaid");
    expect(cash(w, c)).toBeCloseTo(50_000 - due + 1_500, 2);
    expect(payOffOf(w, loan.id)).toBeNull();
    expect(loanHeld(w, truck)).toBeNull();
    expect(finance).toContain("{orders.note(`payoff-${l.id}`)}");
    // The buy sheet on a loan says the lender holds the truck.
    expect(src("ui", "panels", "Showroom.tsx")).toContain('{lenderHoldsOn(w, c.id) ? <p class="small">{PENDING.loanHoldsTruck}</p> : null}');
    expect(PENDING.loanHoldsTruck).toBe("The lender holds the truck until the loan is paid off, so you can't lease it out or scrap it until then.");
    // The switch off: no row.
    const off = world(HOLD_OFF);
    const o = carrier(off, "Off Freight");
    expect(payOffOf(off, purchaseLoan(off, o.c, o.truck, 30_000).id)).toBeNull();
  });
});

// --- B. A tender accepted, then released -----------------------------------------------------------------------------

/** An open van load on the Dallas lane picked up in TOWN, Book now 3.50, posted by no broker. */
function load(w: World, over: Partial<Load> = {}): Load {
  const l: Load = {
    id: w.nextLoadId++, laneId: lane.id, origin: lane.origin, dest: lane.dest, miles: lane.miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 4, spotShipperRate: 4, refRate: 3, ceiling: 4, bookNow: 3.5,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: DRY, originPlace: TOWN, destPlace: PLACE_OF_HUB[lane.dest]!, appointmentT: 1e12, slotT: 0, routeHours: lane.miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...over,
  };
  w.loads.set(l.id, l);
  return l;
}

/** A person's carrier with a direct contract at 3.00/mi and a stake of `stakeFd`, its tender accepted and booked. */
function accepted(cfg: EconomyConfig = ON, stakeFd = 5_000) {
  const w = world(cfg, 23);
  const { c, truck } = carrier(w, "Tender Freight");
  c.tenderAcceptance = 0.5;
  const k: Contract = {
    id: w.nextContractId++, carrierId: c.id, origin: lane.origin, dest: lane.dest, laneId: lane.id, equipment: "van",
    originPlace: TOWN, destPlace: PLACE_OF_HUB[lane.dest]!, ratePerMile: 3, loadsPerWeek: 2,
    startDay: 0, endDay: 91, offerExpiresDay: 0, tendered: 0, accepted: 0, acceptance: 0.5, cut: false, status: "active", stakeFd,
  };
  w.contracts.push(k);
  if (stakeFd > 0) w.ledger.post(w.t, "faucet:starting_grant", contractStakeAccount(k.id), stakeFd, "test");
  const l = load(w, { contractId: k.id, tenderedTo: c.id, tenderUntil: w.t + 12 * 60 });
  expect(applyAction(w, c.id, { type: "accept_tender", truckId: truck.id, loadId: l.id })).toEqual({ ok: true });
  return { w, c, truck, k, l };
}

describe("page batch P32, item B: an accepted tender released counts as refused", () => {
  it("the release cards say the acceptance after it, the stake's slash and the no-show, and the release does just that", () => {
    const { w, c, truck, k, l } = accepted();
    const claim = claimsAt(w, l).releaseEarlyFd;
    const cost = tenderReleaseCost(w, c, l, claim)!;
    expect(cost.slashFd).toBeGreaterThan(0);
    const lines = tenderReleaseLines(w, c, l, claim)!;
    expect(lines).toBe(`${PENDING.tenderRelease(pct(cost.acceptance), fdFull(Math.round(cost.slashFd)), false)} ${PENDING.tenderNoShow}`);
    expect(lines).toBe(`This load is a tender you accepted, so releasing it counts as refusing it. The contract's acceptance drops to ${pct(cost.acceptance)}, and you lose ${fdFull(Math.round(cost.slashFd))} FD of the performance stake for good. Missing its pickup counts as refusing it too.`);
    expect(releaseCard(w, c, l, claim, truck.id).risk).toContain(lines);
    const x = currentRelease(w, truck)!;
    expect(x.load).toBe(l);
    expect(releaseCurrentCard(w, c, x, claim, truck.id).risk).toContain(lines);
    // The release: the stake pays what the card said, the acceptance is what it said.
    const before = w.ledger.balance(contractStakeAccount(k.id));
    expect(applyAction(w, c.id, { type: "release_load", loadId: l.id })).toEqual({ ok: true });
    expect(Math.round(before - w.ledger.balance(contractStakeAccount(k.id)))).toBe(Math.round(cost.slashFd));
    expect(pct(k.acceptance)).toBe(pct(cost.acceptance));
    expect(k.status).toBe("active");
    // Contracts' card: one sentence on acceptance.
    expect(src("ui", "panels", "Contracts.tsx")).toContain('{w.cfg.contracts.releaseCountsRefused === true && c.human ? <p class="muted small">{PENDING.tenderReleaseRule}</p> : null}');
    expect(PENDING.tenderReleaseRule).toBe("An accepted tender counts as refused if you release it before pickup or don't pick it up in time, unless a breakdown forces the release.");
  });

  it("a stake the slash spends: the card says the contract ends, and it does", () => {
    const { w, c, k, l } = accepted(ON, 100);
    const claim = claimsAt(w, l).releaseEarlyFd;
    const cost = tenderReleaseCost(w, c, l, claim)!;
    expect(cost.ends).toBe(true);
    expect(tenderReleaseLines(w, c, l, claim)).toContain("That uses up the stake, so the contract ends.");
    applyAction(w, c.id, { type: "release_load", loadId: l.id });
    expect(k.status).toBe("ended");
  });

  it("nothing added on a load that isn't a tender, with a breakdown's ask on it, or with the switch off", () => {
    const { w, c, truck, l } = accepted();
    const claim = claimsAt(w, l).releaseEarlyFd;
    const plain = load(w);
    expect(tenderReleaseLines(w, c, plain, claim)).toBeNull();
    l.releaseAsk = { truckId: truck.id, fd: 100, t: w.t };
    expect(tenderReleaseLines(w, c, l, 100)).toBeNull();
    expect(releaseCard(w, c, l, 100, truck.id).risk).not.toContain(PENDING.tenderNoShow);
    delete l.releaseAsk;
    const off = accepted(RELEASE_OFF);
    expect(tenderReleaseLines(off.w, off.c, off.l, claim)).toBeNull();
    expect(releaseCard(off.w, off.c, off.l, claim, off.truck.id).risk).not.toContain("a tender you accepted");
  });
});

// --- C. Deferred maintenance ------------------------------------------------------------------------------------------

describe("page batch P32, item C: a switch to deferred maintenance marks the week", () => {
  it("the confirmation says so, and the card's line on full while the week is marked; off, as before", () => {
    const w = world(ON, 41);
    const { c } = carrier(w, "Shop Freight");
    const day = weekdayDate(nextWeeklyCheckDay(w));
    expect(deferredConfirmLine(w, c)).toBe(`If you switch now, this week's skipped maintenance goes on your safety record at the weekly check on ${day}, even if you switch back to full before then. The same goes for any week when a day ends on deferred.`);
    expect(deferredWeekLine(w, c)).toBeNull();
    const policy = (maintenance: "full" | "deferred") => applyAction(w, c.id, { type: "set_compliance", policy: { hos: "legal", speed: "legal", maintenance } });
    policy("deferred");
    expect(c.deferredThisWeek).toBe(true);
    expect(deferredWeekLine(w, c)).toBeNull(); // on deferred, the card says what deferred does, as before
    policy("full");
    expect(deferredWeekLine(w, c)).toBe(`This week's skipped maintenance goes on your safety record at the weekly check on ${day}, because the policy was on deferred this week.`);
    const company = src("ui", "panels", "Company.tsx");
    expect(company).toContain("risk: weekLine ? `${POLICY.confirm.maintDeferred} ${weekLine}` : POLICY.confirm.maintDeferred");
    expect(company).toContain('p.maintenance === "deferred" ? POLICY.maintDeferred : deferredWeekLine(w, c);');
    w.cfg = DEFER_OFF;
    expect(deferredConfirmLine(w, c)).toBeNull();
    expect(deferredWeekLine(w, c)).toBeNull();
  });
});

// --- D. Money called back ----------------------------------------------------------------------------------------------

const CAPITAL = ON.token.staking.roles.broker + ON.permits.brokerLicenseRenewalFd + 20_000;

/** A person's carrier with its brokerage formed on day 0. */
function pair(cfg: EconomyConfig = ON) {
  const w = world(cfg, 31);
  watchBooks(w);
  const c = formCompany(w, { name: "Owner Freight", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
  c.authority.since -= 400;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  const before = { name: c.name, line: callBackSheetLine(w, c, { name: "Owner Brokerage" }, CAPITAL) };
  expect(applyAction(w, c.id, { type: "form_brokerage", name: "Owner Brokerage", capitalFd: CAPITAL })).toEqual({ ok: true });
  const b = partnerOf(w, c)!;
  b.tierGraceDay = null;
  return { w, c, b, before };
}

describe("page batch P32, item D: capital called back at a restart", () => {
  it("the sheets' line reads the engine's figures; the feed tells both companies; the books file it between them", () => {
    const { w, c, b, before } = pair();
    // The brokerage's sheet: the formation's capital, to the day a wind-up reaches it.
    expect(before.line).toBe(PENDING.callBackLine("Owner Freight", weekdayDate(ON.insolvency.capitalCallBack!.callBackDays), fdFull(CAPITAL), "Owner Brokerage"));
    expect(src("ui", "panels", "Brokerage.tsx")).toContain("const formCallBack = callBackSheetLine(w, carrier, { name }, capital);");
    // Move money: what this transfer and the ones before it come to.
    w.t = 10 * DAY;
    const x = capitalCallBackOf(w, c, 30_000)!;
    expect(x.calledFd).toBe(CAPITAL + 30_000);
    expect(callBackSheetLine(w, c, b, 30_000)).toBe(`If Owner Freight is liquidated by ${weekdayDate(x.untilDay)}, up to ${fdFull(CAPITAL + 30_000)} FD you moved can be called back from Owner Brokerage to pay what Owner Freight owes.`);
    expect(src("ui", "panels", "Brokerage.tsx")).toContain("const callBack = why === null ? callBackSheetLine(w, from, to, amount) : null;");
    expect(applyAction(w, c.id, { type: "transfer_capital", fd: 30_000 })).toEqual({ ok: true });
    // The other way, nothing has moved yet: no line.
    expect(callBackSheetLine(w, b, c, 0)).toBeNull();
    // The wind-up: What now? says what the restart can call back.
    w.t = 40 * DAY;
    const moved = CAPITAL + 30_000;
    setCash(w, c, -(moved + 5_000));
    startLiquidation(w, c);
    expect(liquidatingCallBackLine(w, c)).toBe(PENDING.liquidatingCallBack(fdFull(moved), "Owner Brokerage"));
    expect(src("ui", "WhatNow.tsx")).toContain("const back = liquidatingCallBackLine(w, c);");
    // The restart: both companies are told.
    const seen: GameEvent[] = [];
    w.listener = (e) => seen.push(e);
    setCash(w, b, moved - 2_000);
    w.t = 70 * DAY;
    restart(w, c);
    const ev = seen.filter((e): e is Extract<GameEvent, { kind: "capitalCalledBack" }> => e.kind === "capitalCalledBack");
    expect(ev.map((e) => e.companyId)).toEqual([c.id, b.id]);
    const mine = owedEventLine(w, c.id, ev[0]!)!;
    expect(mine).toEqual({ text: `At the restart, ${fdFull(moved)} FD you had moved to Owner Brokerage was called back to pay your company's debts. The rest, ${fdFull(ev[0]!.writtenOffFd)} FD, was written off.`, cls: "warn" });
    const theirs = owedEventLine(w, b.id, ev[1]!)!;
    expect(theirs).toEqual({ text: `${fdFull(moved)} FD was called back from this company to pay Owner Freight's debts at its restart. That was capital you moved here from Owner Freight before it was liquidated. This company is now 2,000 FD under zero.`, cls: "bad" });
    expect(PENDING.calledBackWoundUp("100", "B", null)).toBe("At the restart, 100 FD you had moved to B was called back to pay your company's debts.");
    expect(PENDING.calledBackOther("100", "A", null)).toBe("100 FD was called back from this company to pay A's debts at its restart. That was capital you moved here from A before it was liquidated.");
    const main = src("main.tsx");
    expect(main).toContain('if (other && !((e.kind === "notice" || e.kind === "capitalCalledBack" || e.kind === "feePaidFromCash" || e.kind === "feePaidInWindUp") && ours)) return;');
    expect(main).toContain("if (line) push(s, line.text, line.cls, e.companyId);");
    // The books: the call is money moved between the two companies, on both sides, with words of its own.
    const ref = `capital:call:${b.id}:${c.id}`;
    expect(lineOf(w, c, companyAccount(b.id), ref, true)).toBe("between");
    expect(lineOf(w, b, companyAccount(c.id), ref, false)).toBe("between");
    expect(openMonth(w, c)!.calls).toEqual([{ fd: moved, withId: b.id }]);
    expect(openMonth(w, b)!.calls).toEqual([{ fd: -moved, withId: c.id }]);
    S.game = { w } as never;
    try {
      expect(callLines({ calls: openMonth(w, c)!.calls })).toEqual([`Includes ${fdFull(moved)} FD called back from Owner Brokerage to pay this company's debts at its restart.`]);
      expect(callLines({ calls: openMonth(w, b)!.calls })).toEqual([`Includes ${fdFull(moved)} FD called back to pay Owner Freight's debts at its restart.`]);
    } finally {
      S.game = null;
    }
    expect(src("ui", "MonthReport.tsx")).toContain('{x.line === "between"\n                  ? callLines(r).map((text, i) => (');
  });

  it("a company started again after a wind-up keeps every tab open, its first deliveries ahead of it", () => {
    const { w, c } = pair();
    c.delivered = 0;
    expect(firstLoadLocked(w, c)).toBe(true);
    expect(tabLocked(w, c, "money")).toBe(true);
    setCash(w, c, -5_000);
    startLiquidation(w, c);
    w.t += 40 * DAY;
    restart(w, c);
    expect([c.delivered, c.bankruptcies]).toEqual([0, 1]);
    expect(firstLoadLocked(w, c)).toBe(false);
    expect(tabLocked(w, c, "money")).toBe(false);
  });

  it("with the switch off: no line on either sheet, nothing in What now?", () => {
    const { w, c, b, before } = pair(CALL_OFF);
    expect(before.line).toBeNull();
    expect(callBackSheetLine(w, c, b, 30_000)).toBeNull();
    startLiquidation(w, c);
    expect(liquidatingCallBackLine(w, c)).toBeNull();
  });
});

// --- The return card and the bar ---------------------------------------------------------------------------------------

describe("page batch P32: the return card's first line, and the bar on a phone", () => {
  it("a loan inside its week to be restored has a line of its own, in place of the missed payment's", () => {
    expect(PENDING.awayLines.cure).toHaveLength(1);
    expect(src("ui", "ReturnCard.tsx")).toContain('...(inCureWeek ? ["cure"] : e.missed ? ["missed"] : []),');
  });

  it("with two companies the bar's parts stand closer on a phone", () => {
    expect(src("page.html")).toContain(".topbar.co-carrier, .topbar.co-brokerage { gap: 4px; }");
  });
});

// --- E. The guide ------------------------------------------------------------------------------------------------------

describe("page batch P32, item E: the guide says the four rules, its figures from the config", () => {
  it("each sentence with its switch on, none with it off", () => {
    const html = (cfg: EconomyConfig) => guidePages(cfg).map((p) => p.html).join("\n");
    const on = html(ON);
    expect(on).toContain(lenderHoldsSentence(ON.usedMarket.feePct));
    expect(lenderHoldsSentence(ON.usedMarket.feePct)).toContain(`after the ${Math.round(ON.usedMarket.feePct * 100)}% fee`);
    expect(lenderHoldsSentence(0.08)).toContain("after the 8% fee");
    // Equipment Finance's own list stands only while it lends; there, a truck on lease or for sale isn't borrowed against.
    expect(on.includes("You can't borrow against a truck that's offered for lease, leased out or listed for sale until you have it back.")).toBe(equipmentFinanceLends(ON));
    expect(on).toContain("If you accept a tender and then release it before pickup, or don't pick it up in time, it counts as refused");
    expect(on).toContain("If you switch to deferred maintenance during a week, or end any day of it on deferred,");
    expect(on).toContain(`in the ${ON.insolvency.capitalCallBack!.callBackDays} days before the liquidation began. At the restart, that money, minus what came back, is called back`);
    expect(html(applyLevers(ON, { "insolvency.capitalCallBack.callBackDays": 56 }))).toContain("in the 56 days before the liquidation began");
    expect(html(HOLD_OFF)).not.toContain("The lender holds a truck with a loan on it");
    expect(html(RELEASE_OFF)).not.toContain("If you accept a tender and then release it");
    expect(html(DEFER_OFF)).not.toContain("switch to deferred maintenance");
    expect(html(CALL_OFF)).not.toContain("is called back to pay");
  });
});

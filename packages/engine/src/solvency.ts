import { dayOf } from "./clock.js";
import { emptyReserve, reserveAccount, reserveFd, reserveHeldFd, reserveOn, reserveStats, shelteredFd } from "./cashReserve.js";
import { returnLease } from "./capacity.js";
import { ordersOf } from "./dealer.js";
import { facilitiesOf } from "./demand.js";
import { depositorValue, POOL_ACCOUNT, poolCash, withdraw } from "./finance.js";
import { companyAccount } from "./ledger.js";
import { signPolicy } from "./insurance.js";
import { releaseAll } from "./labor.js";
import { listTrailer, listTruck } from "./market.js";
import { trailersOf } from "./trailers.js";
import { endPlayerLease, leasedOut, ownsTruck } from "./playerLeases.js";
import { withdrawSalesOf } from "./assetSales.js";
import type { Company, OwedCount, OwedEntry } from "./types.js";
import { chargeSettlement } from "./settlement.js";
import { trailerValue, truckValue } from "./dealer.js";
import { forfeitAirdrop } from "./token.js";
import { callBackCapital } from "./brokerage.js";
import { releaseStake } from "./staking.js";
import { billsFromBeforeLaunch, bondHeld, endAdvanceLocks, factoringLog, paperOpen, releaseContractStakes } from "./receivables.js";
import { holdsRestart, retireCompany, windsUpFleet } from "./population.js";
import { handPaperToFactor, settleOwnSidePaperHeld, settlePayables, settleReceivablesHeld } from "./receivables.js";
import { releaseYard } from "./items.js";
import { releaseBusinesses } from "./businesses.js";
import { lockFreePathPay, payLeaseShare } from "./trips.js";
import { companyById, createTruck, freshPaperwork, newSafetyRecord, refundLeaseDeposit, type World } from "./world.js";
import { leaseValueFd } from "./wear.js";
import { repRefile, repRestart, safetyPart, setThreeParts, threePartsOn } from "./reputation.js";
import { tapRule } from "./ruleTap.js";

/**
 * Without seasons the holding cost replaces the year-end burn; with seasons it's
 * off unless configured. Once FD can be sold for dollars, the exit does its job.
 */
export function holdingCostApplies(w: World): boolean {
  if (w.token.launchDay !== null) return w.cfg.token.holdingCostAfterLaunch;
  return !w.cfg.seasonClose.enabled || w.cfg.holdingCost.withSeasons;
}

/** Cash a company can hold free: the larger of the floor and its last four weeks of spending. */
export function workingCapital(w: World, c: Company): number {
  return Math.max(w.cfg.holdingCost.minProtectedFd, c.weeklySpend.reduce((a, b) => a + b, 0));
}

/**
 * Weekly holding cost (a sink) on cash above working capital, and on the
 * Equipment Finance pool's idle cash — so parking a hoard in the pool doesn't
 * dodge it. Money lent out is working and pays nothing.
 */
export function chargeHoldingCost(w: World): void {
  const rate = w.cfg.holdingCost.weeklyRate;
  const bills = billsFromBeforeLaunch(w); // token.launch.betaLocks.paper (off: none)
  for (const c of w.companies) {
    if (c.liquidatingSince !== null || c.retiredDay !== undefined || c.role === "holder") continue; // a wallet outside the game, or a bot that left it, isn't charged
    const acct = companyAccount(c.id);
    const excess = w.ledger.balance(acct) - workingCapital(w, c) - (bills.get(c.id) ?? 0);
    if (excess > 0) w.ledger.post(w.t, acct, "sink:holding_cost", excess * rate, `holding:${c.id}`);
    // The Reserve (cashReserve.ts): sheltered up to its cap, from the week's lowest balance; the rest pays as cash does.
    if (reserveOn(w)) {
      const over = reserveFd(w, c.id) - shelteredFd(w, c);
      if (over > 0.005) {
        w.ledger.post(w.t, reserveAccount(c.id), "sink:holding_cost", over * rate, `holding:${c.id}`);
        reserveStats(w).holdingFd += over * rate;
      }
    }
  }
  const idle = poolCash(w);
  if (idle > 0) w.ledger.post(w.t, POOL_ACCOUNT, "sink:holding_cost", idle * rate, "holding:pool");
}

/**
 * The figure the weekly winding-up check reads. With insolvency.countReserve (the director's sprint §15) it's cash plus
 * the Reserve and what's settling out of it, the claims cap's own figure: what turns into cash within a day, for free,
 * is cash in another drawer. Off, it's cash alone, as before. With insolvency.windUpSettlesFully, a person's company's
 * figure also counts the deposit its NPC lease holds (leaseDepositFd), which its wind-up hands back to pay its debts; with
 * insolvency.countAllDeposits beside it, the deposit of every lease the company holds (allDepositsFd): each comes back when
 * its truck goes back to the lessor. The page's debt lines read this, never their own.
 */
export function windUpFd(w: World, c: Company): number {
  const cash = w.ledger.balance(companyAccount(c.id));
  const held = w.cfg.insolvency.countReserve === true && reserveOn(w) ? cash + reserveHeldFd(w, c.id) : cash;
  if (!settlesFully(w, c)) return held;
  return held + (w.cfg.insolvency.countAllDeposits === true ? allDepositsFd(w, c) : leaseDepositFd(w, c));
}

/** insolvency.windUpSettlesFully binds a person's company. */
export const settlesFully = (w: World, c: Company): boolean => w.cfg.insolvency.windUpSettlesFully === true && c.human;

/** The company's NPC-leased truck, if it has one. */
const npcLeaseOf = (w: World, c: Company) => (w.trucksByCompany.get(c.id) ?? []).find((t) => t.lease === "npc");

/** The deposit the company's NPC-leased truck holds (Truck.depositFd), or 0 with no NPC lease. */
export function leaseDepositFd(w: World, c: Company): number {
  return npcLeaseOf(w, c)?.depositFd ?? 0;
}

/** The deposits of every truck the company leases from the NPC lessor: the free path's and each extra one (capacity.ts leaseTruck). */
export const allDepositsFd = (w: World, c: Company): number =>
  (w.trucksByCompany.get(c.id) ?? []).reduce((s, t) => s + (t.lease !== "owned" ? t.depositFd : 0), 0);

/** insolvency.paysFromHoldings: the payer's own account holding what it could not pay, for its payees (Company.owedTo). */
export const owedAccount = (companyId: number) => `co:owed:${companyId}`;

const cents = (fd: number) => Math.round(fd * 100) / 100;

/**
 * What a company holds to pay another with: its cash and its Reserve (cashReserve.ts reserveHeldFd). The one figure
 * payCompany pays from, releaseOwed releases against and assets.playerLeases.cashBacked checks a lease's take and
 * hand-back against (playerLeases.ts).
 */
export function holdsFd(w: World, companyId: number): number {
  return w.ledger.balance(companyAccount(companyId)) + reserveHeldFd(w, companyId);
}

/**
 * One company pays another `fd` (insolvency.paysFromHoldings, the director's ruling 1 of 2026-12-14), and returns the part
 * paid now. With the switch off, or with neither side a person's company, it posts in full. Otherwise the payer pays what
 * it holds (cash and the Reserve), up to the bill; the rest is charged to it all the same, posted to co:owed:<payer id> and
 * listed in payer.owedTo for the payee, with `count`, what the payee's books count when releaseOwed pays it. The caller
 * counts the part paid now. Both sides are told (GameEvent heldBack).
 */
export function payCompany(w: World, payer: Company, payeeId: number, fd: number, ref: string, count?: OwedCount): number {
  const from = companyAccount(payer.id);
  const to = companyAccount(payeeId);
  if (w.cfg.insolvency.paysFromHoldings !== true || !(payer.human || companyById(w, payeeId).human)) {
    w.ledger.post(w.t, from, to, fd, ref);
    return fd;
  }
  const held = holdsFd(w, payer.id);
  const now = Math.min(fd, Math.max(0, held));
  const rest = cents(fd - now);
  if (rest < 0.01) {
    w.ledger.post(w.t, from, to, fd, ref);
    return fd;
  }
  w.ledger.post(w.t, from, to, now, ref);
  w.ledger.post(w.t, from, owedAccount(payer.id), rest, ref);
  const day = dayOf(w.t, w.cfg);
  const list = (payer.owedTo ??= []);
  const last = list[list.length - 1];
  // The same bill again on the same day to the same payee (a leg's fuel blocks at one station) stands as one entry.
  if (last && last.to === payeeId && last.ref === ref && last.day === day && sameCount(last.count, count)) last.fd = cents(last.fd + rest);
  else list.push({ to: payeeId, fd: rest, ref, day, ...(count ? { count: { ...count } } : {}) });
  const ev = { kind: "heldBack" as const, payerId: payer.id, payeeId, billFd: fd, paidFd: now, heldFd: rest, ref };
  w.listener?.({ ...ev, companyId: payer.id });
  w.listener?.({ ...ev, companyId: payeeId });
  return now;
}

const sameCount = (a: OwedCount | undefined, b: OwedCount | undefined): boolean =>
  a?.revenue === b?.revenue && a?.fee === b?.fee && a?.feeBuyer === b?.feeBuyer && a?.businessId === b?.businessId && a?.truckId === b?.truckId;

/** What the payee's side takes of a held-back bill as `fd` of it is paid (payCompany's `count`), in the order its point takes it. */
function countPaid(w: World, payerId: number, e: OwedEntry, fd: number): void {
  const k = e.count;
  if (!k) return;
  const payee = companyById(w, e.to);
  let cost = k.fee ? chargeSettlement(w, e.to, k.feeBuyer ?? payerId, fd, e.ref) : 0;
  const truck = k.truckId !== undefined ? w.trucks[k.truckId - 1] : undefined;
  const ours = truck !== undefined && truck.id === k.truckId && truck.companyId === e.to;
  if (ours && truck.lease !== "owned") cost += payLeaseShare(w, truck, companyAccount(e.to), fd, e.ref);
  if (k.revenue) {
    payee.operating.revenueFd += fd;
    payee.operating.costFd += cost;
  }
  if (ours) lockFreePathPay(w, payee, truck, fd);
  if (k.businessId !== undefined) {
    const b = w.businesses[k.businessId - 1];
    if (b && b.id === k.businessId && b.ownerId === e.to) b.netFd += fd;
  }
}

/**
 * Weekly, just before the wind-up check (step.ts), and for one company at its restart or retirement (settleOwed): what a
 * company holds back goes to its creditors, oldest bill first, as far as it has climbed back: the least of what is held
 * back and what is held back plus what it holds (cash and the Reserve, as payCompany reads them). At zero or above, all of
 * it. Each payee is told (GameEvent owedPaid) and its books count what is paid.
 */
export function releaseOwed(w: World, only?: Company): void {
  for (const c of only ? [only] : w.companies) {
    const list = c.owedTo;
    if (!list || list.length === 0 || c.retiredDay !== undefined) continue;
    const acct = owedAccount(c.id);
    const heldBack = w.ledger.balance(acct);
    const holds = holdsFd(w, c.id);
    let pay = cents(Math.min(heldBack, Math.max(0, heldBack + holds)));
    let paidOut = 0;
    while (pay >= 0.01 && paidOut < list.length) {
      const e = list[paidOut]!;
      const x = cents(Math.min(e.fd, pay));
      w.ledger.post(w.t, acct, companyAccount(e.to), x, e.ref);
      countPaid(w, c.id, e, x);
      w.listener?.({ kind: "owedPaid", companyId: e.to, payerId: c.id, paidFd: x, ref: e.ref });
      pay = cents(pay - x);
      e.fd = cents(e.fd - x);
      if (e.fd < 0.01) paidOut++;
    }
    if (paidOut > 0) list.splice(0, paidOut);
    if (list.length === 0) delete c.owedTo;
  }
}

/**
 * At a restart (restart, which refile reaches) and at a retirement (settleRetired), before the write-off: what the company
 * holds back is paid as far as it can be (releaseOwed); the rest goes to sink:unpaid, the creditors' loss (GameEvent
 * owedLost each), and its list is cleared; then what every other company still holds back for it goes to sink:unpaid too,
 * and the company is told each payer's part (GameEvent owedForfeited).
 */
export function settleOwed(w: World, c: Company): void {
  releaseOwed(w, c);
  const acct = owedAccount(c.id);
  const left = w.ledger.balance(acct);
  if (left >= 0.01) w.ledger.post(w.t, acct, "sink:unpaid", left, `unpaid:${c.id}`);
  const lost = new Map<number, number>();
  for (const e of c.owedTo ?? []) lost.set(e.to, (lost.get(e.to) ?? 0) + e.fd);
  for (const [to, fd] of lost) w.listener?.({ kind: "owedLost", companyId: to, payerId: c.id, lostFd: cents(fd) });
  delete c.owedTo;
  for (const o of w.companies) {
    if (o === c || !o.owedTo) continue;
    let fd = 0;
    for (const e of o.owedTo) if (e.to === c.id) fd += e.fd;
    if (fd < 0.005) continue;
    o.owedTo = o.owedTo.filter((e) => e.to !== c.id);
    if (o.owedTo.length === 0) delete o.owedTo;
    const lostFd = Math.min(cents(fd), w.ledger.balance(owedAccount(o.id)));
    w.ledger.post(w.t, owedAccount(o.id), "sink:unpaid", lostFd, `unpaid:${o.id}`);
    w.listener?.({ kind: "owedForfeited", companyId: c.id, payerId: o.id, lostFd });
  }
}

/**
 * Weekly: a company too far in the red for too long goes into liquidation. One stopped for a fee (token.fees, a bill
 * unpaid) is checked as any other, its brokerage too; wound up for its debts, it still owes the bill (fees.ts). One in
 * liquidation isn't checked, as one closed for fees is until its comeback: its count stays where it was until restart sets
 * it to 0.
 */
export function checkSolvency(w: World): void {
  const { insolvency } = w.cfg;
  for (const c of w.companies) {
    if (c.liquidatingSince !== null || c.retiredDay !== undefined) continue; // a carrier the population dial retired has left the market
    c.weeksInDebt = windUpFd(w, c) < -insolvency.debtLimitFd ? c.weeksInDebt + 1 : 0;
    if (c.weeksInDebt >= insolvency.weeksInDebt) startLiquidation(w, c);
  }
}

/**
 * Liquidation: the company stops bidding and taking broker freight, pulls any
 * finance deposits, and its facilities close (their slots go back to supply).
 * Its trucks are fire-sold as they come off the road.
 */
export function startLiquidation(w: World, c: Company): void {
  // The factoring log (payment terms): who went under, and with how many owned trucks.
  if (w.cfg.token.payment.enabled) {
    let owned = 0;
    for (const t of w.trucksByCompany.get(c.id) ?? []) if (ownsTruck(w, t)) owned++; // assets.leasedInNotOwned
    factoringLog(w).liquidations.push({ companyId: c.id, day: dayOf(w.t, w.cfg), ownedTrucks: owned });
  }
  c.liquidatingSince = dayOf(w.t, w.cfg);
  delete c.standing; // standing.ts: a company's standing with shippers goes with it
  delete c.standingOwed; // and a tier-reached moment it hadn't seen (its best tier ever stays)
  if (reserveOn(w)) emptyReserve(w, c, `liquidation:${c.id}`); // the Reserve is the company's: it goes to its creditors with its cash
  if (settlesFully(w, c)) handInForDebts(w, c);
  c.suspendedOrders = c.orders;
  c.orders = [];
  releaseContractStakes(w, c); // contract stakes go first to the pool holding the company's paper
  releaseYard(w, c); // the yard is lost; its bond comes back for the creditors
  releaseBusinesses(w, c); // the businesses close; their bonds come back for the creditors
  // The licence stake pays creditors before anything else; under the factoring contract a broker's stays its bond
  // until the paper it backs is paid (processLiquidations releases it then).
  if (!bondHeld(w, c)) releaseStake(w, c);
  for (const o of w.leaseOffers) if (o.status === "open" && o.lessorId === c.id) o.status = "withdrawn"; // assets: no new leases
  withdrawSalesOf(w, c); // …and nothing it listed for sale sells now
  for (const t of w.trucksByCompany.get(c.id)!) w.manualBids.delete(t.id);
  const deposited = depositorValue(w, c.id);
  if (deposited > 0.01) withdraw(w, c.id, deposited);
  for (const f of facilitiesOf(w, c.id)) {
    f.ownerId = 0;
    w.facilitySupply[f.type]++;
  }
  c.bankruptcies++;
  // The staff are let go: nobody keeps paying a dispatcher for a fleet that's being sold.
  releaseAll(w, c);
  forfeitAirdrop(w, c);
  w.metrics.onBankruptcy();
  w.listener?.({ kind: "liquidated", companyId: c.id });
}

/**
 * insolvency.windUpSettlesFully, at a person's company's wind-up start: the NPC lease's deposit is handed back into cash
 * (world.ts refundLeaseDeposit, which also stops the hold toward it), and the open paper the company holds from the world
 * or from the same person's other company is paid to it now, as at its due day (receivables.ts settleOwnSidePaperHeld).
 * Paper another company owes it keeps its due day and is paid to it then; paper sold to a factor stays the factor's. What
 * comes in pays its debts with its cash. The company is told what each brought in (GameEvent windUpSettled).
 */
function handInForDebts(w: World, c: Company): void {
  const npc = npcLeaseOf(w, c);
  const depositFd = npc ? cents(npc.depositFd) : 0;
  if (npc) refundLeaseDeposit(w, npc);
  const paperFd = cents(settleOwnSidePaperHeld(w, c));
  w.listener?.({ kind: "windUpSettled", companyId: c.id, depositFd, paperFd });
}

/**
 * A bot the population dial retires (population.ts retireCompany) leaves nothing behind that can post to its account
 * again (the red team's leak, 2026-11-08: retired bots' facilities kept shipping at a loss from an overdraft nothing
 * bounded, paid to living carriers and never written off — emission the budget never saw). As a liquidation does: its
 * open paper as payer is paid now, its facilities and businesses go back to the market, its yard, stakes and deposits
 * come back to cash, its airdrop is forfeited, its Reserve emptied, its staffing stops; then whatever it still owes is
 * written off through faucet:bankruptcy_writeoff, as a bankruptcy's is, and counted as one.
 */
export function settleRetired(w: World, c: Company): void {
  settlePayables(w, c);
  // insolvency.retireSettlesFully (the red team's 0.25.6 figures): the paper owed to it is paid now, as at its due day, so
  // nothing posts to its account after the retirement.
  if (w.cfg.insolvency.retireSettlesFully === true) settleReceivablesHeld(w, c);
  releaseContractStakes(w, c);
  releaseYard(w, c);
  releaseBusinesses(w, c);
  if (!bondHeld(w, c)) releaseStake(w, c);
  for (const o of w.leaseOffers) if (o.status === "open" && o.lessorId === c.id) o.status = "withdrawn";
  withdrawSalesOf(w, c);
  const deposited = depositorValue(w, c.id);
  if (deposited > 0.01) withdraw(w, c.id, deposited);
  for (const f of facilitiesOf(w, c.id)) {
    f.ownerId = 0;
    w.facilitySupply[f.type]++;
  }
  // Its facilities' loads still on the board or on the road become the NPC market's: a load with no shipper is NPC spot
  // freight (trips.ts), paid from the shipper faucet on the budget, so no delivery after today posts to the owner that
  // is gone.
  for (const l of w.loads.values()) if (l.shipperId === c.id) l.shipperId = null;
  forfeitAirdrop(w, c);
  if (reserveOn(w)) emptyReserve(w, c, `retire:${c.id}`);
  c.autoStaff = false;
  // insolvency.paysFromHoldings: what it held back is paid as far as it can be, and the rest lost, before the write-off.
  settleOwed(w, c);
  const acct = companyAccount(c.id);
  const owed = -w.ledger.balance(acct);
  if (owed > 0.005) {
    w.ledger.forgiveLockDebt(acct);
    endAdvanceLocks(w, c.id);
    // Unpaid debt is FD that was spent but never earned: writing it off is a faucet, tagged so it shows (as restart).
    w.ledger.post(w.t, "faucet:bankruptcy_writeoff", acct, owed, `writeoff:${c.id}`);
    // A wind-down that ends in the red is a bankruptcy of its own; a bot held on the restart was counted when its liquidation began.
    if (c.liquidatingSince === null) {
      c.bankruptcies++;
      w.metrics.onBankruptcy();
    }
  }
  // insolvency.retireSettlesFully: the cash it still holds goes back to circulation through a tagged sink (the reserve in
  // circular mode), not left in an account nothing will spend.
  const left = w.ledger.balance(acct);
  if (w.cfg.insolvency.retireSettlesFully === true && left > 0.005) w.ledger.post(w.t, acct, "sink:retired_cash", left, `retire:cash:${c.id}`);
}

/**
 * Daily: list every owned truck of a liquidating company that's idle, at a fire
 * sale (70% of used value, cut 10 points a week, back to dealer supply below 25%),
 * and hand extra leases back.
 * Once nothing is left — no owned trucks, no orders, no broker freight in flight —
 * what it still owes is written off and the owner restarts on the free path.
 */
export function processLiquidations(w: World): void {
  const { insolvency } = w.cfg;
  const today = dayOf(w.t, w.cfg);
  for (const c of w.companies) {
    if (c.liquidatingSince === null || c.retiredDay !== undefined) continue;
    const fleet = w.trucksByCompany.get(c.id)!;
    for (const t of [...fleet]) {
      // Extra leases go back to the lessor as soon as they're idle; so does a player lessor's tractor.
      if (t.lease === "lessor" && t.status === "idle") {
        returnLease(w, c, t);
        continue;
      }
      if (leasedOut(t)) {
        if (t.status === "idle" || t.status === "parked") endPlayerLease(w, t, true);
        continue;
      }
      if (t.lease !== "owned" || (t.status !== "idle" && t.status !== "parked")) continue;
      const value = truckValue(w, t);
      listTruck(
        w,
        c.id,
        t,
        value * insolvency.fireSaleStartPctOfValue,
        value * insolvency.fireSaleFloorPctOfValue,
        value * insolvency.fireSaleStepPctOfValue,
      );
    }
    // Assets: the trailers in the yard are fire-sold too (unsold, they go for scrap), and its tractors out on
    // lease come back when they're next idle, to be sold with the rest.
    if (w.cfg.assets.enabled) {
      for (const t of w.trucks) if (t.lessorId === c.id && leasedOut(t) && (t.status === "idle" || t.status === "parked")) endPlayerLease(w, t, true);
      for (const tr of [...trailersOf(w, c.id)]) {
        if (tr.status !== "dropped" || tr.lease !== "owned" || tr.refurbUntilT !== null) continue;
        const value = trailerValue(w, tr);
        listTrailer(w, c.id, tr, value * insolvency.fireSaleStartPctOfValue, value * insolvency.fireSaleFloorPctOfValue, value * insolvency.fireSaleStepPctOfValue);
      }
    }
    // Once the fleet is gone, a bankrupt still sits out a few weeks before the restart: going broke isn't a free reset.
    const done = !liquidationHolds(w, c) && today - c.liquidatingSince >= insolvency.restartAfterDays;
    // A broker's bond stays behind its paper until the last invoice is paid (token.payment.factoring.contract).
    if (done && bondHeld(w, c) && paperOpen(w, c.id)) continue;
    if (done && bondHeld(w, c)) releaseStake(w, c);
    // The population dial (population.ts): under the floor a bot that went under leaves the market instead of restarting.
    // insolvency.windUpNpcFleets (the director's §16): so does a failed NPC fleet, counted once as wound up.
    if (done && holdsRestart(w, c)) {
      retireCompany(w, c, windsUpFleet(w, c) ? "failed fleet" : "held");
      continue;
    }
    // A revoked authority waits out its bar; new authority comes with the restart (dailySafety).
    if (done && c.authority.status !== "revoked") restart(w, c);
  }
}

/**
 * What a liquidation still waits for before its end (processLiquidations): a truck that isn't the free path's NPC lease,
 * with assets on an owned trailer (listed ones included) or a tractor out on lease and not retired, a truck on order, or
 * a broker load still open.
 */
export function liquidationHolds(w: World, c: Company): boolean {
  const fleet = w.trucksByCompany.get(c.id)!;
  const trailersLeft = w.cfg.assets.enabled && (trailersOf(w, c.id).some((tr) => tr.lease === "owned") || w.trucks.some((t) => t.lessorId === c.id && leasedOut(t) && t.status !== "retired"));
  return fleet.some((t) => t.lease !== "npc") || trailersLeft || ordersOf(w, c.id).length !== 0 || c.openBrokerLoads !== 0;
}

/**
 * New authority after a revocation and its bar: a new MC with no age, an empty
 * safety record (the account's history stays on `authority`, where vetting sees
 * it), and whatever was still owed discharged. `keepDebts` (token.fees, a comeback after a liquidation for unpaid fees):
 * the same, but nothing owed is discharged (restart).
 */
export function refile(w: World, c: Company, keepDebts = false): void {
  const day = dayOf(w.t, w.cfg);
  c.authority.status = "active";
  c.authority.since = day;
  c.authority.barredUntil = null;
  c.authority.record.push({ day, text: "Filed for new authority." });
  delete c.standing; // standing.ts (the red team's S7): a new authority starts over with every market's shippers
  delete c.standingOwed;
  if (threePartsOn(w)) repRefile(w, c, safetyPart(w, c)); // the red team's R3: the old record's part, kept a year
  c.safety = newSafetyRecord();
  if (threePartsOn(w)) setThreeParts(w, c);
  c.policy = { hos: "legal", speed: "legal", maintenance: "full" };
  if (!keepDebts) c.judgmentFd = 0;
  c.claims = [];
  for (const t of w.trucksByCompany.get(c.id)!) freshPaperwork(t);
  signPolicy(w, c);
  if (c.liquidatingSince !== null) restart(w, c, keepDebts);
}

/**
 * The fresh start after a liquidation: what it still owes is settled and written off, and it starts over on the free
 * path. `keepDebts` (token.fees, a comeback after a liquidation for unpaid fees, which is not a bankruptcy): nothing it
 * owes is settled, called back or written off: its balance, the spend-only FD it owes, what it holds back for its
 * creditors and its judgments stay as they are, and the ordinary insolvency rules read them from then on.
 */
export function restart(w: World, c: Company, keepDebts = false): void {
  // A bot the population dial retired never restarts: held on the free-path restart it kept its liquidation mark, and a
  // refile when its revoked authority's bar ran out restarted it with the free path's NPC truck, whose lease, idle fuel,
  // permits and fuel tax it then paid for years (the red team's leak, 2026-11-08, its last form).
  if (c.retiredDay !== undefined) return;
  const fully = settlesFully(w, c);
  // insolvency.windUpSettlesFully: the paper it holds from the world or from the same person's other company is paid to it
  // now; the paper another company still owes it goes to the NPC factor, which the payer pays at its due day, and the
  // company is paid nothing for it; and a deposit its NPC lease still holds pays its debts too. All before what it held
  // back is settled and the rest written off.
  let paperToFactorFd = 0;
  if (fully && !keepDebts) {
    settleOwnSidePaperHeld(w, c);
    paperToFactorFd = cents(handPaperToFactor(w, c));
    const held = npcLeaseOf(w, c);
    if (held && held.depositFd > 0.005) refundLeaseDeposit(w, held);
  }
  const acct = companyAccount(c.id);
  if (!keepDebts) {
    // insolvency.paysFromHoldings: what it held back is paid as far as it can be, and the rest lost, before the write-off.
    settleOwed(w, c);
    // insolvency.capitalCallBack: then capital moved to the owner's other company is called back, up to what it still
    // owes, so none of it reaches the bills settleOwed has closed.
    const call = callBackCapital(w, c);
    const owed = -w.ledger.balance(acct);
    // The spend-only FD it owes is discharged with the rest (before the write-off, which is free FD and would pay it).
    w.ledger.forgiveLockDebt(acct);
    endAdvanceLocks(w, c.id);
    // Unpaid debt is FD that was spent but never earned: writing it off is a faucet, tagged so it shows.
    if (owed > 0) w.ledger.post(w.t, "faucet:bankruptcy_writeoff", acct, owed, `writeoff:${c.id}`);
    if (call && call.calledFd > 0) {
      const ev = { kind: "capitalCalledBack" as const, woundUpId: c.id, otherId: call.other.id, calledFd: call.calledFd, writtenOffFd: owed > 0 ? cents(owed) : 0 };
      w.listener?.({ ...ev, companyId: c.id });
      w.listener?.({ ...ev, companyId: call.other.id });
    }
  }
  const waitedDays = c.liquidatingSince === null ? 0 : dayOf(w.t, w.cfg) - c.liquidatingSince;
  c.liquidatingSince = null;
  c.weeksInDebt = 0;
  // Judgments are discharged in the bankruptcy, like any other debt (a comeback keeps them).
  if (!keepDebts) c.judgmentFd = 0;
  // What it still holds that was spend-only stays spend-only: a bankruptcy is no way to free locked FD (the red team,
  // 2026-11-03: unlocking it here let a stake of airdrop FD come back free through a liquidation).
  c.freePathLockedFd = Math.min(c.freePathLockedFd, w.ledger.locked(acct));
  c.weeklySpend = [];
  c.orders = c.suspendedOrders;
  c.suspendedOrders = [];
  // A fresh start: no record to trade on, and carriers go back to the NPC lease, of the trailer the company's free path
  // started on (Company.leaseTrailer; a dry van when absent).
  c.reputation = w.cfg.reputation.start;
  c.delivered = 0;
  c.onTime = 0;
  c.late = 0;
  if (c.failed !== undefined) c.failed = 0;
  repRestart(w, c); // reputation.threeParts: experience starts over; the dated service failures stay (the red team's R2)
  const fleet = w.trucksByCompany.get(c.id)!;
  const leased = c.role === "carrier" && !fleet.some((t) => t.lease === "npc") ? createTruck(w, c, "npc", "workhorse", c.leaseTrailer ?? "van") : null;
  // population.humansOnly.standInRestartDeposit: a stand-in's new NPC lease holds its deposit back from pay as a newcomer's
  // and a lease taken again do (world.ts formCompany, capacity.ts leaseAgain).
  if (leased && !fully && w.cfg.population.humansOnly?.standInRestartDeposit === true && c.standIn === true && !c.human) {
    const byValue = w.cfg.freeEntry.leases.byValue;
    if (byValue.enabled) {
      leased.depositDueFd = byValue.depositShare * leaseValueFd(w.cfg, leased);
      tapRule(w, { rule: "restartDeposit", t: w.t, companyId: c.id, truckId: leased.id, n: leased.depositDueFd });
    }
  }
  if (fully) {
    // insolvency.windUpSettlesFully: the NPC lease's deposit starts again from nothing, held back from pay as for a
    // newcomer (world.ts formCompany; trips.ts payLeaseShare).
    const npc = npcLeaseOf(w, c);
    const byValue = w.cfg.freeEntry.leases.byValue;
    if (npc) {
      npc.depositFd = 0;
      npc.depositLockedFd = 0;
      npc.depositDueFd = byValue.enabled ? byValue.depositShare * leaseValueFd(w.cfg, npc) : 0;
    }
    w.listener?.({ kind: "restarted", companyId: c.id, windUps: c.bankruptcies, waitedDays, paperToFactorFd });
  }
  c.suretyClaimedFd = 0;
  // A bankrupt broker's licence lapses with its stake (Jeff, 2026-10-29): it takes no loads until it posts the stake again, from what it earns or buys. No grant.
}

/**
 * Payment terms and factoring (0.18.0, TOKENOMICS.md §4). With `token.payment` on, freight is paid
 * net-N days instead of on delivery: the payee holds a receivable until its due day. A payee may
 * take quick pay (the payer pays now, less a fee) or sign a factoring contract for a term, with a
 * stake behind it: the factoring pool, or the NPC factor as the dearer backstop, advances each
 * invoice now at a discount priced by the payer (NPC shipper paper is safer than a player's) and
 * collects it at due. Leaving the contract early forfeits the stake to the pool. The NPC lessor
 * pays its leased trucks on delivery and takes the paper itself, so the free path runs on no
 * working capital. The surety pool covers a broker's receivable when the broker is wound up before
 * paying, up to the bond, if the pool wrote that broker's bond. Off, every payment posts at once.
 *
 * The contract (token.payment.factoring.contract; Jeff, 2026-11-02) replaces the one-year contract: three game months
 * with the NPC factor over the whole fleet, no stake, no early exit, the discount set by the fleet at signing (a
 * broker's flat), every discount a sink. Under it a broker's accounts payable never pass its posted bond, and the
 * bond pays its paper when its cash can't, the NPC factor's first: so the factor's advance is always matched by a
 * payment, and paying on delivery is never a faucet.
 */
import { launchDraw, samePerson } from "./brokerage.js";
import { dayOf } from "./clock.js";
import { loadCreditPremium, recordPayment } from "./credit.js";
import { noteEmissionCommitment, type NpcPayKind } from "./emission.js";
import { companyAccount } from "./ledger.js";
import { payClaim, poolAccount, poolLineCash, poolMarkup, poolsOn } from "./pools.js";
import { payCompany } from "./solvency.js";
import { stakeAccount } from "./staking.js";
import type { Company, FactoringLog, Load, Receivable } from "./types.js";
import { companyById, operatingTrucks, type World } from "./world.js";

/** Who holds the receivable: the payee, the factoring pool, or an NPC (the factor or the lessor: nothing moves in the game when it collects). */
export const HOLDER_POOL = -1;
export const HOLDER_NPC_FACTOR = -2;

/**
 * An NPC's advance (the factor's or the lessor's) on a company's paper — a broker's, as a rule: the payee is paid now and
 * the payer repays the NPC at the due day into sink:npc_factor. The same FD is a faucet and then a sink, so the ratio
 * of sinks to faucets reads it on both sides (report.ts ratios takes it out); it is not NPC freight pay (the shipper's
 * money reached the broker through faucet:npc_shipper), so the cap's cash column (ledger.npcPaidFd) leaves it out.
 * Advances on NPC shippers' paper keep their tags (faucet:npc_factor, faucet:npc_lessor): the NPC shipper's money, once.
 */
export const NPC_ADVANCE = "faucet:npc_advance";

/**
 * token.payment.advanceKeepsLock, once the token has launched: an NPC's advance on a company's paper (NPC_ADVANCE) lands
 * spend-only, all of it, before any fee is charged: which part of the invoice its payer pays in spend-only FD shows only on the
 * day it pays. In an account in the red, what doesn't fit is owed as spend-only FD (ledger.ts lockOrOwe). Returns the invoice's
 * mark (Receivable.advanceLocked), none when the rule doesn't bind.
 */
function lockAdvance(w: World, payer: number, payee: Company, advanceFd: number): { advanceLocked?: true } {
  if (payer === 0 || w.token.launchDay === null || w.cfg.token.payment.advanceKeepsLock !== true) return {};
  w.ledger.lockOrOwe(companyAccount(payee.id), advanceFd);
  return { advanceLocked: true };
}

/**
 * The payer of an invoice whose advance landed spend-only (lockAdvance) has paid `paidFd` of it to the NPC that holds it, from
 * its cash or from its bond, `lockedFd` of that in spend-only FD: as much as was free is freed in its payee's hands, no more
 * than the payee still holds spend-only. So the payee has the free and the spend-only FD that payment would have brought it.
 */
function freeAdvance(w: World, r: Receivable, paidFd: number, lockedFd: number): void {
  if (r.advanceLocked && paidFd > lockedFd) w.ledger.unlockOrForgive(companyAccount(r.payeeId), paidFd - lockedFd);
}

/**
 * A wind-up has written off what this company owed, its spend-only debt with it (solvency.ts): the open invoices it was
 * advanced on lose their mark, so a payer's later payment leaves the company's FD as it is.
 */
export function endAdvanceLocks(w: World, payeeId: number): void {
  for (const r of w.receivables) if (r.payeeId === payeeId && r.advanceLocked) delete r.advanceLocked;
}

/** Stakes behind a company's contracts (factoring, the insurance deductible): returned at term, the pool's recourse before that. */
export const contractAccount = (companyId: number) => `co:contract:${companyId}`;

export interface Bill {
  /** Company id, or 0 for an NPC payer (then `faucet` names the money's source). */
  payer: number;
  faucet?: string;
  payee: Company;
  amountFd: number;
  ref: string;
  /** The haul was on an NPC-leased truck: the lessor pays on delivery and takes the paper. */
  leased?: boolean;
  /** The truck that hauled it, for a contract that isn't whole-fleet. */
  truckId?: number;
  /**
   * A player shipper's paper (its facility freight), even when the shipper is a broker company: no bond stands behind
   * it, so it is never bought on delivery, cashed now or paid from a broker's bond (the red team's E3-FACBOND).
   */
  shipperPaper?: boolean;
  /** An NPC shipper's bill: who posted the load, for the emission cap's tally (emission.ts npcPayKind); spot when unsaid. */
  npcKind?: NpcPayKind;
  /**
   * Standing (standing.ts, the net tier): the paper falls due in these days, not token.payment.termsDays, and a factor's
   * discount on it scales with the shorter wait. Unsaid, the usual terms.
   */
  termsDays?: number;
}

/** The factoring contract (token.payment.factoring.contract) is the rule: payment terms on and the switch on. */
export const contractOn = (w: World) => w.cfg.token.payment.enabled && w.cfg.token.payment.factoring.contract.enabled;

/** The world's factoring log, made on first use. */
export function factoringLog(w: World): FactoringLog {
  return (w.factoringLog ??= {
    contracts: [],
    lapses: 0,
    tendersCapped: 0,
    tendersToBoard: 0,
    bookingsCapped: 0,
    bondPaidFd: 0,
    bondToNpcFd: 0,
    uncoveredFd: 0,
    overdraftFd: 0,
    brokered: { loads: 0, payFd: 0, miles: 0 },
    direct: { loads: 0, payFd: 0, miles: 0 },
    liquidations: [],
    firstInService: {},
    capNoticeDay: {},
  });
}

/** A carrier's discount per invoice for a fleet of this many trucks: straight lines between the schedule's points, flat past either end. */
export function factoringRate(w: World, trucks: number): number {
  const pts = w.cfg.token.payment.factoring.contract.rateByTrucks;
  const n = Math.max(1, trucks);
  if (n <= pts[0]![0]) return pts[0]![1];
  for (let i = 1; i < pts.length; i++) {
    const [n0, r0] = pts[i - 1]!;
    const [n1, r1] = pts[i]!;
    if (n <= n1) return r0 + ((r1 - r0) * (n - n0)) / (n1 - n0);
  }
  return pts.at(-1)![1];
}

/** What the company would pay per invoice if it signed today: a broker's flat rate, a carrier's by its fleet. */
export function factoringRateFor(w: World, c: Company): number {
  return c.role === "broker" ? w.cfg.token.payment.factoring.contract.brokerRate : factoringRate(w, operatingTrucks(w, c.id));
}

/** Opens a term of the contract (a signing or a renewal): the rate from the fleet now, fixed for the term. */
function openContract(w: World, c: Company, renewal: boolean): void {
  const k = w.cfg.token.payment.factoring.contract;
  const today = dayOf(w.t, w.cfg);
  const trucks = operatingTrucks(w, c.id);
  const rate = factoringRateFor(w, c);
  const log = factoringLog(w);
  log.contracts.push({ companyId: c.id, day: today, trucks, rate, renewal, broker: c.role === "broker", invoicesFd: 0, feesFd: 0 });
  const truckIds = k.wholeFleet ? undefined : (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "parked" && t.status !== "listed").map((t) => t.id);
  c.factoring = { until: today + k.months * w.cfg.time.daysPerMonth, stakeFd: 0, rate, trucks, renew: false, truckIds, log: log.contracts.length - 1 };
  c.payTerms = "factor";
}

/** Brokers' books for the AP cap, in one pass: what each owes carriers on loads booked and not yet paid, and what it has posted. */
export interface BrokerBook {
  /** Accounts payable: loads booked (in flight, at the cleared rate; a re-posted one at the rate its double broker took it at) and invoices delivered and unpaid. */
  apFd: number;
  /** Loads tendered to it and still open on the board, at their ceiling. */
  postedFd: number;
}

export function brokerBooks(w: World): Map<number, BrokerBook> {
  const books = new Map<number, BrokerBook>();
  const book = (id: number) => {
    let b = books.get(id);
    if (!b) books.set(id, (b = { apFd: 0, postedFd: 0 }));
    return b;
  };
  for (const load of w.loads.values()) {
    if (load.brokerId === null) continue;
    if (load.doubleBroker) book(load.brokerId).apFd += load.doubleBroker.upstreamRate * load.miles;
    else if (load.status === "open") book(load.brokerId).postedFd += load.ceiling * load.miles;
    else if (load.status === "assigned" || load.status === "inTransit") book(load.brokerId).apFd += load.clearedRate * load.miles;
  }
  for (const r of w.receivables) if (r.payer !== 0) book(r.payer).apFd += r.amountFd;
  return books;
}

/** A broker's accounts payable now (exact; the hot paths use brokerBooks once a pass). */
export const brokerApFd = (w: World, brokerId: number) => brokerBooks(w).get(brokerId)?.apFd ?? 0;

/** The broker's posted bond: its stake (the licence stake and anything posted over it). */
export const postedBondFd = (c: Company) => c.stakedFd;

/** The AP cap's check: null when the broker's payables stay within its bond with `addFd` more, else why not. */
export function apCapBlock(w: World, broker: Company, book: BrokerBook | undefined, addFd: number, posted = false): string | null {
  if (!contractOn(w) || broker.role !== "broker") return null;
  const owed = (book?.apFd ?? 0) + (posted ? (book?.postedFd ?? 0) : 0);
  const bond = postedBondFd(broker);
  if (owed + addFd <= bond + 0.005) return null;
  return `${broker.name} can't owe carriers more than its bond of ${Math.round(bond)} FD, and it already ${posted ? "owes or has posted" : "owes"} ${Math.round(owed)} FD`;
}

/** A booking on a broker's load (a sealed bid won, a book-now taken): refused when it would push the broker's payables over its bond. */
export function bookingCapBlock(w: World, load: Load, rate: number, books?: Map<number, BrokerBook>): string | null {
  if (load.brokerId === null || load.doubleBroker || !contractOn(w)) return null; // a re-posted load's broker already owes it at the rate it was taken at
  const broker = companyById(w, load.brokerId);
  const all = books ?? brokerBooks(w);
  const block = apCapBlock(w, broker, all.get(broker.id), rate * load.miles);
  if (block) {
    factoringLog(w).bookingsCapped++;
    return block;
  }
  let b = all.get(broker.id);
  if (!b) all.set(broker.id, (b = { apFd: 0, postedFd: 0 }));
  b.apFd += rate * load.miles;
  return null;
}

/**
 * bookingCapBlock's test alone: why the booking would be refused on these books, or null, with nothing added to a book and
 * nothing counted. board.ts clearRound reads it before it chooses which of a truck's bids to award (dispatcher.limits.bestWin).
 */
export function bookingCapWouldBlock(w: World, load: Load, rate: number, books: Map<number, BrokerBook>): string | null {
  if (load.brokerId === null || load.doubleBroker || !contractOn(w)) return null;
  const broker = companyById(w, load.brokerId);
  return apCapBlock(w, broker, books.get(broker.id), rate * load.miles);
}

/** NPC-held paper (the factor's, the lessor's) a broker still owes, other than `exceptId`: the first call on its bond. */
function npcPaperOf(w: World, payerId: number, exceptId: number): number {
  let s = 0;
  for (const r of w.receivables) if (r.payer === payerId && r.holder === HOLDER_NPC_FACTOR && r.id !== exceptId) s += r.amountFd;
  return s;
}

/** Player brokerages: everything a broker owes other than `exceptId` and its own carrier's paper, which the bond pays last. */
function paperAheadOfOwn(w: World, payerId: number, exceptId: number): number {
  let s = 0;
  for (const r of w.receivables) if (r.payer === payerId && r.id !== exceptId && !samePerson(w, payerId, r.payeeId)) s += r.amountFd;
  return s;
}

/**
 * Pays up to `amountFd` of a broker's paper out of its bond (its stake), to whoever holds it. Returns what it paid. The FD is
 * what the broker staked, its spend-only FD first.
 */
function drawBond(w: World, broker: Company, amountFd: number, r: Receivable): number {
  // In cents, within what the stake account holds, so the bond and its account agree.
  const pay = Math.min(Math.round(amountFd * 100), Math.round(broker.stakedFd * 100), Math.round(Math.max(0, w.ledger.balance(stakeAccount(broker.id))) * 100)) / 100;
  if (pay <= 0.005) return 0;
  freeAdvance(w, r, pay, w.ledger.post(w.t, stakeAccount(broker.id), holderAccount(r), pay, `receivable:${r.id}`));
  broker.stakedFd -= pay;
  const log = factoringLog(w);
  log.bondPaidFd += pay;
  if (r.holder === HOLDER_NPC_FACTOR) log.bondToNpcFd += pay;
  return pay;
}

// The NPC factor's paper is repaid into sink:npc_factor; paper handed to it with no advance (Receivable.noAdvance) pays sink:unpaid.
const holderAccount = (r: Receivable) =>
  r.holder === HOLDER_POOL ? poolAccount("factoring") : r.holder === HOLDER_NPC_FACTOR ? (r.noAdvance ? "sink:unpaid" : "sink:npc_factor") : companyAccount(r.holder);

/**
 * A broker's paper falls due under the contract: paid from its cash as far as that goes, then from its bond (the NPC
 * factor's and lessor's paper first: a company's is paid from the bond only past what the NPC holders are still owed),
 * and only then, past the bond, from an overdraft, or, wound up, not at all.
 */
function settleBrokerPaper(w: World, payer: Company, r: Receivable): void {
  const to = holderAccount(r);
  const ref = `receivable:${r.id}`;
  const npcHolder = r.holder === HOLDER_NPC_FACTOR;
  const amount = r.amountFd;
  r.amountFd = 0; // settled today, whatever is paid: the rest of today's pass no longer counts it as owed
  // Player brokerages (brokerage.ts launchHold): paper open at the launch reset is paid first from the beta bond kept
  // behind it, so the brokerage's new FD doesn't pay for beta freight and the carrier is paid after the reset.
  let fromHold = 0;
  const hold = payer.launchBond;
  if (hold && hold.paper.includes(r.id)) {
    fromHold = drawBond(w, payer, Math.min(amount, Math.max(0, hold.heldFd - hold.drawnFd)), r);
    launchDraw(payer, r.id, fromHold, w);
  }
  const fromCash = Math.min(amount - fromHold, Math.max(0, w.ledger.balance(companyAccount(payer.id))));
  if (fromCash > 0.005) freeAdvance(w, r, fromCash, w.ledger.post(w.t, companyAccount(payer.id), to, fromCash, ref));
  let rest = amount - fromHold - fromCash;
  // Player brokerages (brokerage.ts): its own carrier's paper stands last in the bond's queue, and stays out of credit.
  const own = samePerson(w, payer.id, r.payeeId);
  if (rest > 0.005) {
    // Own paper is paid last from the bond, and never from a beta bond kept across the launch (brokerage.ts launchHold).
    const room = own && payer.launchBond ? 0 : Math.max(0, payer.stakedFd - (npcHolder ? 0 : own ? paperAheadOfOwn(w, payer.id, r.id) : npcPaperOf(w, payer.id, r.id)));
    const drawn = drawBond(w, payer, Math.min(rest, room), r);
    if (payer.launchBond) launchDraw(payer, r.id, drawn, w); // the beta bond kept behind this paper (brokerage.ts)
    rest -= drawn;
  }
  if (!own) recordPayment(payer, amount, fromHold + fromCash < amount - 0.005);
  if (rest <= 0.005) return;
  const log = factoringLog(w);
  if (payer.liquidatingSince !== null) {
    if (npcHolder) log.uncoveredFd += rest;
    refundSettlement(w, r, rest); // token.settlementFee: the fee back on the part past the bond that's written off
    w.metrics.onShipperDefault();
    return;
  }
  if (npcHolder) log.overdraftFd += rest;
  // insolvency.paysFromHoldings: to a company holder, what the payer holds pays and the rest is held back for it.
  if (r.holder > 0) payCompany(w, payer, r.holder, rest, ref);
  else freeAdvance(w, r, rest, w.ledger.post(w.t, companyAccount(payer.id), to, rest, ref));
}

/**
 * Calls a broker's bond on all its paper at once (its stake is about to go: slashed on a revocation, or burned at the
 * launch reset): the NPC factor's and lessor's paper first, then its carriers', as far as the bond goes.
 */
export function callBond(w: World, c: Company): void {
  if (!contractOn(w) || c.role !== "broker") return;
  // The NPC holders first, the owner's own carrier (player brokerages) last.
  const own = (r: Receivable) => Number(samePerson(w, c.id, r.payeeId));
  const mine = w.receivables.filter((r) => r.payer === c.id && !r.shipperPaper).sort((a, b) => own(a) - own(b) || Number(b.holder === HOLDER_NPC_FACTOR) - Number(a.holder === HOLDER_NPC_FACTOR) || a.dueDay - b.dueDay);
  for (const r of mine) {
    const paid = drawBond(w, c, r.amountFd, r);
    if (paid > 0.005 && !own(r)) recordPayment(c, paid, true);
    r.amountFd -= paid;
  }
  w.receivables = w.receivables.filter((r) => r.amountFd > 0.005);
}

/** Under the contract a broker's licence stake stays behind its paper through a liquidation, until the paper is paid. */
export const bondHeld = (w: World, c: Company) => contractOn(w) && c.role === "broker";
export const paperOpen = (w: World, companyId: number) => w.receivables.some((r) => r.payer === companyId);

function payNow(w: World, b: Bill, amountFd: number): void {
  if (amountFd <= 0) return;
  // insolvency.paysFromHoldings: a company payer pays what it holds and the rest is held back for the payee.
  if (b.payer !== 0) {
    payCompany(w, companyById(w, b.payer), b.payee.id, amountFd, b.ref);
    return;
  }
  w.ledger.post(w.t, b.faucet!, companyAccount(b.payee.id), amountFd, b.ref);
}

/** The stake a factoring contract takes: two weeks of invoices, sized by the fleet, or a flat sum for a broker or shipper. None under the contract. */
export function factoringStake(w: World, c: Company): number {
  if (contractOn(w)) return 0;
  const f = w.cfg.token.payment.factoring;
  return c.role === "carrier" ? f.stakePerTruckFd * Math.max(1, operatingTrucks(w, c.id)) : f.stakeBrokerFd;
}

/** Signs a factoring contract for the term: the stake is locked and every invoice is factored until it ends. */
export function signFactoring(w: World, c: Company): string | null {
  if (!w.cfg.token.payment.enabled) return "payment terms aren't available";
  if (contractOn(w)) {
    // The contract: signing opens a term; signing again while one runs renews it at its end.
    if (c.liquidatingSince !== null) return "in liquidation";
    if (c.factoring) {
      c.factoring.renew = true;
      c.factoring.thenTerms = undefined;
      return null;
    }
    openContract(w, c, false);
    return null;
  }
  if (c.factoring) return null;
  if (c.liquidatingSince !== null) return "in liquidation";
  const stake = factoringStake(w, c);
  if (w.ledger.balance(companyAccount(c.id)) < stake) return "not enough FD for the contract's stake";
  w.ledger.post(w.t, companyAccount(c.id), contractAccount(c.id), stake, `contract:factoring:${c.id}`);
  c.factoring = { until: dayOf(w.t, w.cfg) + w.cfg.token.payment.factoring.termDays, stakeFd: stake };
  c.payTerms = "factor";
  // The report counts the old contract's signings too (it renews by itself while terms stay "factor").
  factoringLog(w).contracts.push({ companyId: c.id, day: dayOf(w.t, w.cfg), trucks: operatingTrucks(w, c.id), rate: 0, renewal: false, broker: c.role === "broker", invoicesFd: 0, feesFd: 0 });
  return null;
}

/** Under the contract there's no early exit: asking for net or quick pay lets the term lapse into them at its end. */
export function setContractTerms(c: Company, terms: "net" | "quick" | "factor"): void {
  if (!c.factoring) return;
  c.factoring.renew = terms === "factor";
  c.factoring.thenTerms = terms === "factor" ? undefined : terms;
}

/** Ends the contract: at term the stake comes back; early, it is forfeited to the pool. */
export function endFactoring(w: World, c: Company, early: boolean): void {
  const k = c.factoring;
  if (!k) return;
  const ref = `contract:factoring:${c.id}`;
  if (early && w.cfg.token.payment.factoring.earlyExitForfeits) {
    w.ledger.post(w.t, contractAccount(c.id), poolAccount("factoring"), k.stakeFd, ref);
    w.pools.factoring.premiumsFd += k.stakeFd;
  } else {
    w.ledger.post(w.t, contractAccount(c.id), companyAccount(c.id), k.stakeFd, ref);
  }
  c.factoring = null;
  if (c.payTerms === "factor") c.payTerms = "net";
}

/** Liquidation: contract stakes go first to the pool that holds the company's paper, the rest back to cash for the creditors. */
export function releaseContractStakes(w: World, c: Company): void {
  if (c.factoring && c.factoring.rate !== undefined) {
    // The contract ends with the company's liquidation; it has no stake, and the factor keeps the paper it bought.
    c.factoring = null;
    c.payTerms = "net";
  }
  if (c.factoring) {
    const exposed = w.receivables.some((r) => r.payeeId === c.id && r.holder === HOLDER_POOL);
    const to = exposed ? poolAccount("factoring") : companyAccount(c.id);
    w.ledger.post(w.t, contractAccount(c.id), to, c.factoring.stakeFd, `contract:factoring:${c.id}`);
    if (exposed) w.pools.factoring.premiumsFd += c.factoring.stakeFd;
    c.factoring = null;
    c.payTerms = "net";
  }
  if (c.insuranceStakeFd > 0) {
    w.ledger.post(w.t, contractAccount(c.id), companyAccount(c.id), c.insuranceStakeFd, `contract:insurance:${c.id}`);
    c.insuranceStakeFd = 0;
  }
}

/** Pays, or bills: the payee's terms decide what it gets today and what it waits for. */
export function bill(w: World, b: Bill): void {
  const k = w.cfg.token.payment;
  if (b.amountFd <= 0) return;
  // The emission cap (emission.ts): an NPC shipper's invoice draws on the budget here, whichever route below pays it; so
  // does the NPC market's purchase of a facility's goods (trips.ts; red team, 2026-11-08), which paid outside it before.
  if (b.payer === 0 && b.faucet === "faucet:npc_shipper") noteEmissionCommitment(w, b.amountFd, b.npcKind ?? "spot");
  else if (b.payer === 0 && b.faucet === "faucet:npc_market") noteEmissionCommitment(w, b.amountFd, b.npcKind ?? "market");
  if (!k.enabled) {
    payNow(w, b, b.amountFd);
    return;
  }
  const payee = b.payee;
  const termsDays = b.termsDays !== undefined ? Math.min(b.termsDays, k.termsDays) : k.termsDays;
  const dueDay = dayOf(w.t, w.cfg) + termsDays;
  // Standing's net terms: the factor waits that much less for its money, so its discount is that much smaller.
  const sooner = b.termsDays !== undefined && k.termsDays > 0 ? termsDays / k.termsDays : 1;
  // Player brokerages (brokerage.ts): paper between an owner's own two companies waits net, never factored or quick-paid.
  if (b.payer !== 0 && samePerson(w, b.payer, payee.id)) {
    w.receivables.push({ ...(b.shipperPaper ? { shipperPaper: true } : {}), id: w.nextReceivableId++, payer: b.payer, faucet: b.faucet, payeeId: payee.id, amountFd: b.amountFd, dueDay, holder: payee.id });
    return;
  }
  if (k.lessorPaysOnDelivery && b.leased) {
    // The lessor's share already covers same-day pay: it pays now and collects the paper itself. On a company's paper (a
    // broker's) that is an advance the payer repays into sink:npc_factor, tagged apart (NPC_ADVANCE) so the ratio can be read
    // without the wash and the cap's cash column counts NPC shippers' money once.
    w.ledger.post(w.t, b.payer === 0 ? "faucet:npc_lessor" : NPC_ADVANCE, companyAccount(payee.id), b.amountFd, b.ref);
    const locked = lockAdvance(w, b.payer, payee, b.amountFd);
    w.receivables.push({ ...(b.shipperPaper ? { shipperPaper: true } : {}), id: w.nextReceivableId++, payer: b.payer, faucet: b.faucet, payeeId: payee.id, amountFd: b.amountFd, dueDay, holder: HOLDER_NPC_FACTOR, ...locked });
    return;
  }
  const f = payee.factoring;
  if (contractOn(w) && f && f.rate !== undefined) {
    // The contract: the NPC factor buys NPC shippers' paper (always paid) and a bonded broker's, on delivery, at the
    // term's discount. A player shipper's paper has no bond behind it yet, and waits for its due day.
    const bought = b.payer === 0 || (!b.shipperPaper && companyById(w, b.payer).role === "broker");
    const covered = !f.truckIds || b.truckId === undefined || f.truckIds.includes(b.truckId);
    if (bought && covered) {
      const fee = b.amountFd * f.rate * sooner;
      w.ledger.post(w.t, b.payer === 0 ? "faucet:npc_factor" : NPC_ADVANCE, companyAccount(payee.id), b.amountFd, b.ref);
      const locked = lockAdvance(w, b.payer, payee, b.amountFd);
      // The discount is a sink that refills the reserve, as the lessor's share does (never a burn).
      w.ledger.post(w.t, companyAccount(payee.id), "sink:factoring_fee", fee, b.ref);
      w.receivables.push({ ...(b.shipperPaper ? { shipperPaper: true } : {}), id: w.nextReceivableId++, payer: b.payer, faucet: b.faucet, payeeId: payee.id, amountFd: b.amountFd, dueDay, holder: HOLDER_NPC_FACTOR, ...locked });
      payee.operating.costFd += fee;
      const entry = f.log !== undefined ? factoringLog(w).contracts[f.log] : undefined;
      if (entry) {
        entry.invoicesFd += b.amountFd;
        entry.feesFd += fee;
      }
      return;
    }
    w.receivables.push({ ...(b.shipperPaper ? { shipperPaper: true } : {}), id: w.nextReceivableId++, payer: b.payer, faucet: b.faucet, payeeId: payee.id, amountFd: b.amountFd, dueDay, holder: payee.id });
    return;
  }
  const terms = payee.factoring ? "factor" : payee.payTerms === "factor" ? "net" : payee.payTerms;
  if (terms === "quick") {
    // The payer pays now and keeps the fee: a company payer books it as revenue, an NPC just never mints it.
    const fee = b.amountFd * k.quickPayPct;
    payNow(w, b, b.amountFd - fee);
    payee.operating.costFd += fee;
    if (b.payer !== 0) companyById(w, b.payer).operating.costFd -= fee;
    return;
  }
  if (terms === "factor") {
    // Under contract: the pool advances the invoice at the discount for this payer's paper when capitalised; the NPC factor backstops it, dearer.
    const f = k.factoring;
    const markup = poolsOn(w) ? poolMarkup(w, "factoring") : null;
    // A player's paper is priced by its credit: strong paper at the base, weak paper up to premiumMax over it.
    const rate = b.payer === 0 ? f.discountNpc : f.discountPlayer * (1 + loadCreditPremium(w, b.payer));
    const discount = b.amountFd * rate * (markup ?? w.cfg.token.pools.factoring.backstopMarkup) * sooner;
    const advance = b.amountFd - discount;
    if (markup !== null && poolLineCash(w, "factoring") >= advance) {
      w.ledger.post(w.t, poolAccount("factoring"), companyAccount(payee.id), advance, b.ref);
      w.pools.factoring.premiumsFd += discount;
      w.pools.factoring.exposureFd += b.amountFd;
      w.receivables.push({ ...(b.shipperPaper ? { shipperPaper: true } : {}), id: w.nextReceivableId++, payer: b.payer, faucet: b.faucet, payeeId: payee.id, amountFd: b.amountFd, dueDay, holder: HOLDER_POOL });
    } else {
      w.ledger.post(w.t, b.payer === 0 ? "faucet:npc_factor" : NPC_ADVANCE, companyAccount(payee.id), advance, b.ref);
      const locked = lockAdvance(w, b.payer, payee, advance);
      w.receivables.push({ ...(b.shipperPaper ? { shipperPaper: true } : {}), id: w.nextReceivableId++, payer: b.payer, faucet: b.faucet, payeeId: payee.id, amountFd: b.amountFd, dueDay, holder: HOLDER_NPC_FACTOR, ...locked });
    }
    payee.operating.costFd += discount;
    return;
  }
  w.receivables.push({ ...(b.shipperPaper ? { shipperPaper: true } : {}), id: w.nextReceivableId++, payer: b.payer, faucet: b.faucet, payeeId: payee.id, amountFd: b.amountFd, dueDay, holder: payee.id });
}

/**
 * Cash now (token.payment.cashNow; Jeff, 2026-11-02): what selling this open invoice to the NPC factor today costs,
 * as a share of its face, or why it can't be sold. The contract's rate when one runs, else the spot rate, plus the
 * aging surcharge for each day since the invoice was raised (its due day less the payment terms).
 */
export function cashNowRate(w: World, c: Company, r: Receivable): number | string {
  const k = w.cfg.token.payment;
  if (!k.enabled || !k.cashNow.enabled) return "Cash now isn't open";
  if (r.holder !== c.id || r.payeeId !== c.id || r.amountFd <= 0.005) return "that isn't an open invoice of yours";
  if (c.liquidatingSince !== null) return "the company is being liquidated";
  const today = dayOf(w.t, w.cfg);
  if (r.dueDay <= today) return "it falls due today";
  // Paper that always pays: an NPC shipper's; or that a bond backs: a broker's, under the AP cap. Not a player
  // shipper's (no bond behind it), and never paper between one owner's two companies (brokerage.ts).
  if (r.payer !== 0 && (r.shipperPaper || companyById(w, r.payer).role !== "broker")) return "a player shipper's invoice has no bond behind it";
  if (r.payer !== 0 && samePerson(w, r.payer, c.id)) return "invoices between your companies can't be cashed early";
  const age = Math.max(0, today - (r.dueDay - k.termsDays));
  const base = c.factoring && c.factoring.rate !== undefined ? c.factoring.rate : k.cashNow.spotPct;
  return base + Math.min(k.cashNow.agingCap, k.cashNow.agingPerDay * age);
}

/**
 * Cash now: the NPC factor buys the invoice today, less the fee (a sink); it collects at the due day as factored paper. After a
 * launch with token.launch.betaLocks.paper on, an invoice from before it brings spend-only FD, whatever its payer later pays
 * it with; any other company's invoice goes by token.payment.advanceKeepsLock (lockAdvance).
 */
export function cashInvoice(w: World, c: Company, receivableId: number): string | null {
  const r = w.receivables.find((x) => x.id === receivableId);
  if (!r) return "no such invoice";
  const rate = cashNowRate(w, c, r);
  if (typeof rate === "string") return rate;
  const ref = `cashnow:${r.id}`;
  const fee = r.amountFd * rate;
  w.ledger.post(w.t, r.payer === 0 ? "faucet:npc_factor" : NPC_ADVANCE, companyAccount(c.id), r.amountFd, ref);
  if (fromBeforeLaunch(w, r)) w.ledger.lockOrOwe(companyAccount(c.id), r.amountFd);
  else if (lockAdvance(w, r.payer, c, r.amountFd).advanceLocked) r.advanceLocked = true;
  w.ledger.post(w.t, companyAccount(c.id), "sink:factoring_fee", fee, ref);
  c.operating.costFd += fee;
  r.holder = HOLDER_NPC_FACTOR;
  const log = factoringLog(w);
  const t = (log.cashNow ??= { invoices: 0, fd: 0, feeFd: 0, underContract: 0, companies: [] });
  t.invoices++;
  t.fd += r.amountFd;
  t.feeFd += fee;
  if (c.factoring) t.underContract++;
  if (!t.companies.includes(c.id)) t.companies.push(c.id);
  return null;
}

/** What a company is owed and has not yet collected (its own receivables, not the factored ones). */
export function receivablesOf(w: World, companyId: number): number {
  let s = 0;
  for (const r of w.receivables) if (r.holder === companyId) s += r.amountFd;
  return s;
}

/** Daily: contracts at term renew or end; receivables due today are collected; a broker wound up before paying leaves its holder to the surety. */
export function dailyReceivables(w: World): void {
  const k = w.cfg.token.payment;
  if (!k.enabled) return;
  const today = dayOf(w.t, w.cfg);
  // The factoring log: the day each carrier first runs an owned truck.
  const log = factoringLog(w);
  for (const c of w.companies) {
    if (c.role !== "carrier" || c.firstOwnedTruckDay === null || log.firstInService[c.id] !== undefined) continue;
    if ((w.trucksByCompany.get(c.id) ?? []).some((t) => t.lease === "owned")) log.firstInService[c.id] = today;
  }
  for (const c of w.companies) {
    const f = c.factoring;
    if (!f || f.until > today || c.liquidatingSince !== null) continue;
    if (f.rate !== undefined) {
      // The contract at its end: renewed for another term at the rate the fleet now sets, or lapsed into the terms asked for.
      if (f.renew && contractOn(w)) openContract(w, c, true);
      else {
        c.factoring = null;
        c.payTerms = f.thenTerms ?? "net";
        factoringLog(w).lapses++;
      }
      continue;
    }
    if (c.payTerms !== "factor") {
      endFactoring(w, c, false);
      continue;
    }
    // Renewed for another term, the stake brought up to the fleet it now covers.
    const stake = factoringStake(w, c);
    const delta = stake - f.stakeFd;
    if (delta > 0 && w.ledger.balance(companyAccount(c.id)) >= delta) {
      w.ledger.post(w.t, companyAccount(c.id), contractAccount(c.id), delta, `contract:factoring:${c.id}`);
      f.stakeFd = stake;
    } else if (delta < 0) {
      w.ledger.post(w.t, contractAccount(c.id), companyAccount(c.id), -delta, `contract:factoring:${c.id}`);
      f.stakeFd = stake;
    }
    f.until = today + k.factoring.termDays;
  }
  if (w.receivables.length === 0) return;
  const keep: Receivable[] = [];
  for (const r of w.receivables) {
    if (r.dueDay > today) {
      keep.push(r);
      continue;
    }
    settleReceivable(w, r);
  }
  w.receivables = keep;
}

/**
 * One receivable paid, at its due day or early (a retirement, solvency.ts settleRetired): an NPC's from its faucet, a
 * broker's contract paper from its cash then its bond, a liquidating payer's as far as its surety goes (the holder loses
 * the rest), anyone else's from cash in hand or an overdraft; the pool's exposure and the credit record move with it.
 */
export function settleReceivable(w: World, r: Receivable): void {
  const toAcct = holderAccount(r);
  if (r.holder === HOLDER_POOL) w.pools.factoring.exposureFd = Math.max(0, w.pools.factoring.exposureFd - r.amountFd);
  if (r.payer === 0) {
    // An NPC paying an NPC moves nothing inside the game.
    if (r.holder !== HOLDER_NPC_FACTOR) w.ledger.post(w.t, r.faucet!, toAcct, r.amountFd, `receivable:${r.id}`);
    return;
  }
  const payer = companyById(w, r.payer);
  if (contractOn(w) && payer.role === "broker" && !r.shipperPaper) {
    // The contract: a broker's paper is paid from its cash, then its bond (the NPC factor's first).
    settleBrokerPaper(w, payer, r);
    return;
  }
  const own = samePerson(w, payer.id, r.payeeId); // player brokerages: own paper stays out of credit
  if (payer.liquidatingSince !== null) {
    if (!own) recordPayment(payer, r.amountFd, true);
    // The payer is being wound up: a broker's bond covers its carrier, as far as the surety pool goes; otherwise the holder loses.
    const bondLeft = Math.max(0, w.cfg.token.staking.roles.broker - payer.suretyClaimedFd);
    let covered = 0;
    if (payer.role === "broker" && payer.suretyWriter === "pool" && r.holder !== HOLDER_NPC_FACTOR && bondLeft > 0.01) {
      covered = payClaim(w, "surety", toAcct, Math.min(r.amountFd, bondLeft), `surety:${r.id}`);
      payer.suretyClaimedFd += covered;
    } else if (r.holder === HOLDER_POOL) {
      w.pools.factoring.claimsFd += r.amountFd;
    }
    // token.settlementFee: paper written off (a player shipper's, or a wound-up broker's) gives its carrier back the fee on
    // the part lost.
    refundSettlement(w, r, r.amountFd - covered);
    w.metrics.onShipperDefault();
    return;
  }
  // Paid with cash in hand, or from an overdraft: the difference is the credit record.
  if (!own) recordPayment(payer, r.amountFd, w.ledger.balance(companyAccount(payer.id)) < r.amountFd);
  // insolvency.paysFromHoldings: to a company holder, what the payer holds pays and the rest is held back for it.
  if (r.holder > 0) payCompany(w, payer, r.holder, r.amountFd, `receivable:${r.id}`);
  else freeAdvance(w, r, r.amountFd, w.ledger.post(w.t, companyAccount(payer.id), toAcct, r.amountFd, `receivable:${r.id}`));
}

/**
 * The fee back on paper written off (the economy's follow-up, economy-settlement-fee-pair-2026-11-13.md §1): the load fee
 * is booked at delivery on gross, so a carrier whose player shipper is wound up before it pays had paid the fee on money
 * it never got. The share of the fee on the part lost comes back out of the burn, under the same tag (ledger.unburn), to
 * the payee, but only while the payee still holds the paper: paper sold to a factor was paid, and the loss is the factor's.
 * Here, not in settlement.ts, so this module takes no new import (safety.ts reads economics.ts's fmtInt at load).
 */
export function refundSettlement(w: World, r: Receivable, lostFd: number): number {
  const f = r.fee;
  if (!f || r.holder !== r.payeeId || !(lostFd > 0) || !(f.onFd > 0) || !(f.fd > 0)) return 0;
  const part = Math.min(1, lostFd / f.onFd);
  const back = w.ledger.unburn(w.t, companyAccount(r.payeeId), f.fd * part, f.lockedFd * part, `fee:refund:receivable:${r.id}`);
  companyById(w, r.payeeId).operating.costFd -= back; // the fee was a cost of the trip (trips.ts deliver)
  f.fd -= back;
  f.lockedFd = Math.max(0, f.lockedFd * (1 - part));
  f.onFd = Math.max(0, f.onFd - lostFd);
  return back;
}

/**
 * insolvency.retireSettlesFully: the open paper a retiring company holds, paid to it now (solvency.ts settleRetired), as it
 * would be at the due day; paper it sold to a factor stays with the factor.
 */
export function settleReceivablesHeld(w: World, c: Company): void {
  const held = w.receivables.filter((r) => r.holder === c.id);
  if (held.length === 0) return;
  for (const r of held) settleReceivable(w, r);
  w.receivables = w.receivables.filter((r) => r.holder !== c.id);
}

/**
 * token.launch.betaLocks.paper, at the start of the launch: the open paper companies hold whose payer is the world (an NPC) is
 * paid to them now, as at its due day, and then what a person's company owes the same person's other one, as far as its cash
 * goes. Paper sold to a factor stays with the factor, and paper one person's company owes another's keeps its due day. Returns
 * the FD each company was paid, by its id.
 */
export function settleLaunchPaper(w: World): Map<number, number> {
  const paidFd = new Map<number, number>();
  const got = (r: Receivable, fd: number) => paidFd.set(r.holder, (paidFd.get(r.holder) ?? 0) + fd);
  const open: Receivable[] = [];
  for (const r of w.receivables) {
    if (r.payer !== 0 || r.holder <= 0) {
      open.push(r);
      continue;
    }
    settleReceivable(w, r);
    got(r, r.amountFd);
  }
  for (const r of open) {
    if (r.holder <= 0 || !samePerson(w, r.payer, r.holder)) continue;
    const from = companyAccount(r.payer);
    const fd = Math.min(r.amountFd, Math.max(0, w.ledger.balance(from)));
    if (!(fd > 0)) continue;
    w.ledger.post(w.t, from, companyAccount(r.holder), fd, `receivable:${r.id}`);
    got(r, fd);
    r.amountFd -= fd;
  }
  w.receivables = open.filter((r) => r.amountFd > 0.005);
  return paidFd;
}

/**
 * token.launch.betaLocks.paper: what each company still owes on open paper as the reset reaches it, by its id, no more than it
 * was just paid (`paidFd`, settleLaunchPaper). It keeps that much through the reset over its working capital, spend-only
 * (token.ts launchToken), so the invoices that would have paid its bills still do.
 */
export function launchBillsFd(w: World, paidFd: ReadonlyMap<number, number>): Map<number, number> {
  const bills = owedByPayer(w, () => true);
  for (const [id, fd] of bills) bills.set(id, Math.min(fd, paidFd.get(id) ?? 0));
  return bills;
}

/** Whether one company owed another this invoice when the token launched with betaLocks.paper on: it was raised, its payment terms before its due day, before the launch day. */
const fromBeforeLaunch = (w: World, r: Receivable): boolean =>
  r.payer !== 0 && w.token.launchDay !== null && w.token.launch?.betaLocks?.paperFd !== undefined && r.dueDay - w.cfg.token.payment.termsDays < w.token.launchDay;

/** token.launch.betaLocks.paper: what each company still owes on invoices from before the launch, by its id: the weekly holding cost leaves that much of its cash alone (solvency.ts chargeHoldingCost). */
export const billsFromBeforeLaunch = (w: World): Map<number, number> => owedByPayer(w, (r) => fromBeforeLaunch(w, r));

function owedByPayer(w: World, counts: (r: Receivable) => boolean): Map<number, number> {
  const owed = new Map<number, number>();
  for (const r of w.receivables) if (r.payer > 0 && counts(r)) owed.set(r.payer, (owed.get(r.payer) ?? 0) + r.amountFd);
  return owed;
}

/**
 * insolvency.windUpSettlesFully (solvency.ts startLiquidation and restart): the open paper a person's company holds whose
 * payer is the world (an NPC) or the same person's other company, paid to it now, as at its due day. Paper another company
 * owes it keeps its due day. Returns the FD the company's cash took in.
 */
export function settleOwnSidePaperHeld(w: World, c: Company): number {
  const mine = (r: Receivable) => r.holder === c.id && (r.payer === 0 || samePerson(w, r.payer, c.id));
  const held = w.receivables.filter(mine);
  if (held.length === 0) return 0;
  const before = w.ledger.balance(companyAccount(c.id));
  for (const r of held) settleReceivable(w, r);
  w.receivables = w.receivables.filter((r) => !mine(r));
  return w.ledger.balance(companyAccount(c.id)) - before;
}

/**
 * insolvency.windUpSettlesFully (solvency.ts restart): the paper a restarting person's company still holds goes to the NPC
 * factor, with no advance and no fee: the payer pays it at its due day as any paper the factor holds, and the company is
 * paid nothing for it. No advance was made on it, so the payment is no repayment of one: it is marked (Receivable.noAdvance)
 * and goes to sink:unpaid, not sink:npc_factor. Returns its face value.
 */
export function handPaperToFactor(w: World, c: Company): number {
  let fd = 0;
  for (const r of w.receivables) {
    if (r.holder !== c.id) continue;
    r.holder = HOLDER_NPC_FACTOR;
    r.noAdvance = true;
    fd += r.amountFd;
  }
  return fd;
}

/** A company's open paper as payer, paid now (a retirement, solvency.ts settleRetired), as it would be at the due day. */
export function settlePayables(w: World, c: Company): void {
  const mine = w.receivables.filter((r) => r.payer === c.id);
  if (mine.length === 0) return;
  for (const r of mine) settleReceivable(w, r);
  w.receivables = w.receivables.filter((r) => r.payer !== c.id);
}
